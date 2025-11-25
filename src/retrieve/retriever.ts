/**
 * Retriever - Implements hybrid search with vector search + BM25 + reranking
 * Uses Jina AI Reranker for final ranking and query expansion for better retrieval
 */

import axios from 'axios';
import type { SearchResult, RetrievalOptions, VectorSearchFilter } from '../types/index.js';
import { VectorStore } from '../embed/vector_store.js';
import { Embedder } from '../embed/embedder.js';
import { BM25 } from './bm25.js';
import { QueryExpander } from './query_expander.js';
import { ContextualCompressor } from './contextual_compressor.js';
import { HyDE } from './hyde.js';
import { CrossEncoderReranker } from './cross_encoder_reranker.js';
import { QueryClassifier } from './query_classifier.js';
import { QueryCache } from './query_cache.js';
import { MultiQueryRetriever } from './multi_query_retriever.js';
import { MMRSelector } from './mmr_selector.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { RetrievalError } from '../utils/errors.js';

interface JinaRerankerResponse {
  model: string;
  usage: {
    total_tokens: number;
  };
  results: Array<{
    index: number;
    relevance_score: number;
    document: {
      text: string;
    };
  }>;
}

export class Retriever {
  private vectorStore: VectorStore;
  private embedder: Embedder;
  private bm25: BM25;
  private queryExpander: QueryExpander;
  private contextualCompressor: ContextualCompressor;
  private hyde: HyDE;
  private crossEncoderReranker: CrossEncoderReranker;
  private queryClassifier: QueryClassifier;
  private queryCache: QueryCache;
  private multiQueryRetriever: MultiQueryRetriever;
  private mmrSelector: MMRSelector;
  private rerankerModel: string;
  private jinaApiKey: string;
  private useHybridSearch: boolean;
  private useQueryExpansion: boolean;
  private useContextualCompression: boolean;
  private useHyDE: boolean;
  private useCrossEncoder: boolean;
  private useQueryClassification: boolean;
  private useMultiQuery: boolean;
  private useMMR: boolean;

  constructor(
    vectorStore: VectorStore,
    embedder: Embedder,
    useHybridSearch: boolean = true,
    useQueryExpansion: boolean = true,
    useContextualCompression: boolean = false, // Disabled by default (costs tokens)
    useHyDE: boolean = false, // Disabled by default (costs tokens)
    useCrossEncoder: boolean = false, // Disabled by default (slower but more accurate)
    useQueryClassification: boolean = false, // Disabled by default (costs tokens)
    useMultiQuery: boolean = false, // Disabled by default (costs tokens, but high impact)
    useMMR: boolean = false // Disabled by default (improves diversity)
  ) {
    this.vectorStore = vectorStore;
    this.embedder = embedder;
    this.bm25 = new BM25();
    this.queryExpander = new QueryExpander(useQueryExpansion);
    this.contextualCompressor = new ContextualCompressor(useContextualCompression);
    this.hyde = new HyDE(useHyDE);
    this.crossEncoderReranker = new CrossEncoderReranker(useCrossEncoder);
    this.queryClassifier = new QueryClassifier(useQueryClassification);
    this.queryCache = new QueryCache(); // Initialize query cache
    this.multiQueryRetriever = new MultiQueryRetriever(useMultiQuery);
    this.mmrSelector = new MMRSelector(useMMR);
    this.rerankerModel = config.jina.rerankerModel;
    this.jinaApiKey = config.jina.apiKey;
    this.useHybridSearch = useHybridSearch;
    this.useQueryExpansion = useQueryExpansion;
    this.useContextualCompression = useContextualCompression;
    this.useHyDE = useHyDE;
    this.useCrossEncoder = useCrossEncoder;
    this.useQueryClassification = useQueryClassification;
    this.useMultiQuery = useMultiQuery;
    this.useMMR = useMMR;
  }

  /**
   * Index documents for BM25 search
   */
  async indexDocumentsForBM25(documents: Array<{ id: string; text: string }>): Promise<void> {
    try {
      logger.info(`Indexing ${documents.length} documents for BM25`);
      this.bm25.addDocuments(documents);
      const stats = this.bm25.getStats();
      logger.info(`BM25 index ready: ${stats.documentCount} docs, vocab size: ${stats.vocabularySize}`);
    } catch (error) {
      logger.error('Failed to index documents for BM25:', error);
      throw new RetrievalError(
        'Failed to index documents for BM25',
        { documentCount: documents.length },
        error as Error
      );
    }
  }

  /**
   * Retrieve relevant chunks for a query using hybrid search with query expansion
   */
  async retrieve(query: string, options: RetrievalOptions = {}): Promise<SearchResult[]> {
    const startTime = Date.now();

    try {
      // Step 0: Check cache first
      const cached = this.queryCache.get(query, options);
      if (cached) {
        const cacheTime = Date.now() - startTime;
        logger.info(`Cache hit! Returned ${cached.length} results in ${cacheTime}ms`);
        return cached;
      }

      // Step 1: Classify query if enabled (adaptive retrieval)
      const useClassification = options.useQueryClassification ?? this.useQueryClassification;
      let classification;
      let adaptiveTopK = options.topK || 15;

      if (useClassification) {
        classification = await this.queryClassifier.classify(query);
        logger.info(`Query classified as: ${classification.type} (confidence: ${classification.confidence.toFixed(2)})`);

        // Use suggested topK if not explicitly provided
        if (!options.topK) {
          adaptiveTopK = classification.suggestedTopK;
          logger.debug(`Using adaptive topK: ${adaptiveTopK} for ${classification.type} query`);
        }
      }

      logger.info(`Retrieving results for query: "${query}" (hybrid: ${this.useHybridSearch}, expansion: ${this.useQueryExpansion}, HyDE: ${this.useHyDE}, classification: ${useClassification}, multiQuery: ${this.useMultiQuery})`);

      // Step 1: Generate multiple query variations if multi-query is enabled
      const multiQueryResult = this.useMultiQuery
        ? await this.multiQueryRetriever.generateVariations(query, { numVariations: 3 })
        : { original: query, variations: [], allQueries: [query] };

      if (multiQueryResult.variations.length > 0) {
        logger.info(`Generated ${multiQueryResult.variations.length} query variations for multi-query retrieval`);
      }

      // Step 2: Retrieve for each query variation (if multi-query enabled)
      let allResults: SearchResult[] = [];

      for (const queryVariation of multiQueryResult.allQueries) {
        // Step 2a: Generate hypothetical answer if HyDE is enabled
        const hydeResult = this.useHyDE
          ? await this.hyde.generateHypotheticalAnswer(queryVariation)
          : { original: queryVariation, hypotheticalAnswer: '', combined: queryVariation };

        if (hydeResult.hypotheticalAnswer) {
          logger.debug(`Generated hypothetical answer (${hydeResult.hypotheticalAnswer.length} chars)`);
        }

        // Step 2b: Expand query if enabled (use HyDE result if available)
        const queryForExpansion = hydeResult.hypotheticalAnswer ? hydeResult.combined : queryVariation;
        const expandedQuery = this.useQueryExpansion
          ? await this.queryExpander.expand(queryForExpansion, 2)
          : { original: queryForExpansion, expansions: [], combined: queryForExpansion };

        if (expandedQuery.expansions.length > 0) {
          logger.debug(`Query expansions: ${expandedQuery.expansions.join(', ')}`);
        }

        // Step 2c: Generate query embeddings (dense and sparse)
        const queryEmbedding = await this.embedder.embedQuery(expandedQuery.combined);
        const querySparse = this.embedder.embedQuerySparse(expandedQuery.original);

        // Step 2d: Hybrid search with native RRF (if enabled)
        const topK = adaptiveTopK;
        let variationResults: SearchResult[];

        if (this.useHybridSearch) {
          // Use Qdrant's native hybrid search with RRF
          logger.debug('Using native Qdrant hybrid search with RRF');
          variationResults = await this.vectorStore.hybridSearch(
            queryEmbedding,
            querySparse,
            topK,
            this.buildFilter(options)
          );
          logger.debug(`Hybrid search returned ${variationResults.length} results for variation`);
        } else {
          // Dense vector search only
          variationResults = await this.vectorStore.search({
            query: queryEmbedding,
            topK,
            filter: this.buildFilter(options),
          });
          logger.debug(`Vector search returned ${variationResults.length} results for variation`);
        }

        allResults.push(...variationResults);
      }

      // Step 3: Deduplicate results from multiple queries
      let combinedResults = this.useMultiQuery
        ? this.multiQueryRetriever.deduplicateResults(allResults)
        : allResults;

      logger.info(`Combined ${allResults.length} results → ${combinedResults.length} after deduplication`);

      if (combinedResults.length === 0) {
        return [];
      }

      // Step 4: Rerank results (use original query for reranking)
      let rerankedResults = await this.rerank(query, combinedResults);

      // Step 4.5: Apply cross-encoder reranking if enabled (for highest precision)
      if (this.useCrossEncoder) {
        rerankedResults = await this.crossEncoderReranker.rerank(
          query,
          rerankedResults
        );
        logger.info(`Applied cross-encoder reranking to ${rerankedResults.length} results`);
      }

      // Step 5: Apply contextual compression if enabled
      let finalResults = rerankedResults;
      if (this.useContextualCompression) {
        const topK = Math.min(options.topK || 5, rerankedResults.length);
        const topResults = rerankedResults.slice(0, topK);
        finalResults = await this.contextualCompressor.compress(query, topResults);
        logger.info(`Applied contextual compression to ${finalResults.length} results`);
      }

      // Step 5.5: Apply MMR for diversity if enabled
      const useMMR = options.useMMR ?? this.useMMR;
      if (useMMR) {
        const queryEmbedding = await this.embedder.embedQuery(query);
        finalResults = this.mmrSelector.select(
          queryEmbedding,
          finalResults.length > 0 ? finalResults : rerankedResults,
          {
            lambda: options.mmrLambda ?? 0.5,
            topK: options.topK || 5
          }
        );
        logger.info(`Applied MMR selection for diversity: ${finalResults.length} results`);
      } else if (!this.useContextualCompression) {
        // Return top N results after reranking (if neither compression nor MMR used)
        const finalTopK = Math.min(options.topK || 5, rerankedResults.length);
        finalResults = rerankedResults.slice(0, finalTopK);
      }

      const retrievalTime = Date.now() - startTime;
      logger.info(`Retrieved ${finalResults.length} results in ${retrievalTime}ms`);

      // Cache the results
      this.queryCache.set(query, options, finalResults);

      return finalResults;
    } catch (error) {
      logger.error('Error during retrieval:', error);
      throw new RetrievalError(
        'Failed to retrieve results',
        { query, options },
        error as Error
      );
    }
  }

  /**
   * Enable or disable query expansion
   */
  setQueryExpansion(enabled: boolean): void {
    this.useQueryExpansion = enabled;
    this.queryExpander.setEnabled(enabled);
    logger.info(`Query expansion ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Enable or disable hybrid search
   */
  setHybridSearch(enabled: boolean): void {
    this.useHybridSearch = enabled;
  }

  /**
   * Enable or disable MMR (Maximal Marginal Relevance) for diversity
   */
  setMMR(enabled: boolean): void {
    this.useMMR = enabled;
    this.mmrSelector.setEnabled(enabled);
    logger.info(`MMR selection ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Combine vector and BM25 results using Reciprocal Rank Fusion (RRF)
   * RRF formula: score = sum(1 / (k + rank)) for each ranking
   */
  private combineResults(
    vectorResults: SearchResult[],
    bm25Results: Array<{ id: string; score: number }>,
    k: number = 60
  ): SearchResult[] {
    const rrfScores = new Map<string, number>();
    const resultMap = new Map<string, SearchResult>();

    // Add vector search scores
    vectorResults.forEach((result, index) => {
      const rank = index + 1;
      const rrfScore = 1 / (k + rank);
      rrfScores.set(result.chunk.id, rrfScore);
      resultMap.set(result.chunk.id, result);
    });

    // Add BM25 scores
    bm25Results.forEach((result, index) => {
      const rank = index + 1;
      const rrfScore = 1 / (k + rank);
      const existingScore = rrfScores.get(result.id) || 0;
      rrfScores.set(result.id, existingScore + rrfScore);
    });

    // Convert to SearchResult array and sort by RRF score
    const combined: SearchResult[] = Array.from(rrfScores.entries())
      .map(([id, score]) => {
        const result = resultMap.get(id);
        if (!result) {
          logger.warn(`BM25 result ${id} not found in vector results, skipping`);
          return null;
        }
        return {
          ...result,
          score, // Update with RRF score
        };
      })
      .filter((r): r is SearchResult => r !== null)
      .sort((a, b) => b.score - a.score);

    return combined;
  }

  /**
   * Rerank search results using Jina AI Reranker
   */
  private async rerank(query: string, results: SearchResult[]): Promise<SearchResult[]> {
    try {
      logger.debug(`Reranking ${results.length} results`);

      // Prepare documents for reranking
      const documents = results.map(r => r.chunk.text);

      // Call Jina Reranker API
      const response = await retryWithBackoff(
        () => this.callRerankerAPI(query, documents),
        3,
        1000
      );

      // Map reranked results back to SearchResult format
      const rerankedResults: SearchResult[] = response.results.map(result => {
        const originalResult = results[result.index];
        return {
          ...originalResult,
          score: result.relevance_score,
          rank: result.index + 1,
        };
      });

      // Sort by relevance score (descending)
      rerankedResults.sort((a, b) => b.score - a.score);

      logger.debug(`Reranking complete`);
      return rerankedResults;
    } catch (error) {
      logger.warn('Reranking failed, returning original results:', error);
      return results;
    }
  }

  /**
   * Call Jina AI Reranker API
   */
  private async callRerankerAPI(query: string, documents: string[]): Promise<JinaRerankerResponse> {
    const response = await axios.post<JinaRerankerResponse>(
      'https://api.jina.ai/v1/rerank',
      {
        model: this.rerankerModel,
        query,
        documents,
        top_n: Math.min(documents.length, 10), // Return top 10 after reranking
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.jinaApiKey}`,
        },
        timeout: 30000,
      }
    );

    return response.data;
  }

  /**
   * Build filter from retrieval options
   */
  private buildFilter(options: RetrievalOptions): VectorSearchFilter | undefined {
    const filter: VectorSearchFilter = {};

    if (options.sourceTypes && options.sourceTypes.length > 0) {
      filter.sourceTypes = options.sourceTypes;
    }

    if (options.dateRange) {
      filter.dateRange = options.dateRange;
    }

    if (options.specificSources && options.specificSources.length > 0) {
      filter.specificSources = options.specificSources;
    }

    return Object.keys(filter).length > 0 ? filter : undefined;
  }

  /**
   * Enable or disable contextual compression
   */
  setContextualCompression(enabled: boolean): void {
    this.useContextualCompression = enabled;
    this.contextualCompressor.setEnabled(enabled);
    logger.info(`Contextual compression ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Enable or disable HyDE (Hypothetical Document Embeddings)
   */
  setHyDE(enabled: boolean): void {
    this.useHyDE = enabled;
    this.hyde.setEnabled(enabled);
    logger.info(`HyDE ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Enable or disable cross-encoder reranking
   * Cross-encoders provide 10-15% better precision but are slower
   */
  setCrossEncoder(enabled: boolean): void {
    this.useCrossEncoder = enabled;
    this.crossEncoderReranker.setEnabled(enabled);
    logger.info(`Cross-encoder reranking ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Enable or disable query classification
   * Query classification enables adaptive retrieval based on query type
   */
  setQueryClassification(enabled: boolean): void {
    this.useQueryClassification = enabled;
    this.queryClassifier.setEnabled(enabled);
    logger.info(`Query classification ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Enable or disable multi-query retrieval
   * Multi-query generates multiple query variations for better coverage
   */
  setMultiQuery(enabled: boolean): void {
    this.useMultiQuery = enabled;
    this.multiQueryRetriever.setEnabled(enabled);
    logger.info(`Multi-query retrieval ${enabled ? 'enabled' : 'disabled'}`);
  }


  /**
   * Get current retrieval configuration
   */
  getConfig(): {
    hybridSearch: boolean;
    queryExpansion: boolean;
    contextualCompression: boolean;
    hyde: boolean;
    crossEncoder: boolean;
    queryClassification: boolean;
    multiQuery: boolean;
  } {
    return {
      hybridSearch: this.useHybridSearch,
      queryExpansion: this.useQueryExpansion,
      contextualCompression: this.useContextualCompression,
      hyde: this.useHyDE,
      crossEncoder: this.useCrossEncoder,
      queryClassification: this.useQueryClassification,
      multiQuery: this.useMultiQuery,
    };
  }

  /**
   * Enable or disable query caching
   */
  setQueryCache(enabled: boolean): void {
    this.queryCache.setEnabled(enabled);
    logger.info(`Query cache ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Clear the query cache
   */
  clearQueryCache(): void {
    this.queryCache.clear();
  }

  /**
   * Get query cache statistics
   */
  getQueryCacheStats() {
    return this.queryCache.getStats();
  }
}

