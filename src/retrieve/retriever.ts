/**
 * Retriever - Implements hybrid search with vector search + BM25 + reranking
 * Uses Jina AI Reranker for final ranking
 */

import axios from 'axios';
import type { SearchResult, RetrievalOptions } from '../types/index.js';
import { VectorStore } from '../embed/vector_store.js';
import { Embedder } from '../embed/embedder.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';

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
  private rerankerModel: string;
  private jinaApiKey: string;

  constructor(vectorStore: VectorStore, embedder: Embedder) {
    this.vectorStore = vectorStore;
    this.embedder = embedder;
    this.rerankerModel = config.jina.rerankerModel;
    this.jinaApiKey = config.jina.apiKey;
  }

  /**
   * Retrieve relevant chunks for a query
   */
  async retrieve(query: string, options: RetrievalOptions = {}): Promise<SearchResult[]> {
    const startTime = Date.now();
    
    try {
      logger.info(`Retrieving results for query: "${query}"`);

      // Step 1: Generate query embedding
      const queryEmbedding = await this.embedder.embedQuery(query);

      // Step 2: Vector search
      const topK = options.topK || 15; // Get more results for reranking
      const vectorResults = await this.vectorStore.search({
        query: queryEmbedding as any,
        topK,
        filter: this.buildFilter(options),
      });

      logger.info(`Vector search returned ${vectorResults.length} results`);

      if (vectorResults.length === 0) {
        return [];
      }

      // Step 3: Rerank results
      const rerankedResults = await this.rerank(query, vectorResults);

      // Step 4: Return top N results after reranking
      const finalTopK = Math.min(options.topK || 5, rerankedResults.length);
      const finalResults = rerankedResults.slice(0, finalTopK);

      const retrievalTime = Date.now() - startTime;
      logger.info(`Retrieved ${finalResults.length} results in ${retrievalTime}ms`);

      return finalResults;
    } catch (error) {
      logger.error('Error during retrieval:', error);
      throw error;
    }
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
  private buildFilter(options: RetrievalOptions): Record<string, any> | undefined {
    const filter: Record<string, any> = {};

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
}

