/**
 * Cross-Encoder Reranker - High-precision reranking using cross-encoder models
 * 
 * Cross-encoders jointly encode query and document pairs for more accurate relevance scoring.
 * They are slower than bi-encoders but provide 10-15% better precision.
 * 
 * Use cases:
 * - Final reranking after bi-encoder retrieval
 * - High-stakes applications requiring maximum accuracy
 * - When comparing a small number of candidates (< 100)
 * 
 * Trade-offs:
 * - Pros: Higher accuracy, better semantic understanding
 * - Cons: Slower (O(n) vs O(1) for bi-encoders), more expensive
 */

import axios from 'axios';
import type { SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { RetrievalError } from '../utils/errors.js';

export interface CrossEncoderOptions {
  model?: string;
  topK?: number;
  scoreThreshold?: number;
}

interface JinaRerankResponse {
  model: string;
  usage: {
    total_tokens: number;
    prompt_tokens: number;
  };
  results: Array<{
    index: number;
    document: {
      text: string;
    };
    relevance_score: number;
  }>;
}

export class CrossEncoderReranker {
  private apiKey: string;
  private model: string;
  private enabled: boolean;

  constructor(enabled: boolean = false, model?: string) {
    this.apiKey = config.jina.apiKey;
    this.model = model || config.jina.rerankerModel;
    this.enabled = enabled;
  }

  /**
   * Enable or disable cross-encoder reranking
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Cross-encoder reranking ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if cross-encoder reranking is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Rerank search results using cross-encoder model
   * 
   * @param query - The search query
   * @param results - Initial search results to rerank
   * @param options - Reranking options
   * @returns Reranked search results
   */
  async rerank(
    query: string,
    results: SearchResult[],
    options: CrossEncoderOptions = {}
  ): Promise<SearchResult[]> {
    if (!this.enabled || results.length === 0) {
      return results;
    }

    const startTime = Date.now();
    const topK = options.topK || results.length;
    const scoreThreshold = options.scoreThreshold;

    try {
      logger.info(`Cross-encoder reranking ${results.length} results for query: "${query}"`);

      // Prepare documents for reranking
      const documents = results.map(r => r.chunk.text);

      // Call Jina AI Reranker API
      const rerankScores = await retryWithBackoff(
        () => this.callRerankAPI(query, documents, topK),
        3,
        1000
      );

      // Create new results with cross-encoder scores
      const rerankedResults: SearchResult[] = rerankScores.map(item => {
        const originalResult = results[item.index];
        return {
          ...originalResult,
          score: item.relevance_score,
          rank: undefined, // Will be set after sorting
        };
      });

      // Sort by cross-encoder score (descending)
      rerankedResults.sort((a, b) => b.score - a.score);

      // Apply score threshold if specified
      let filteredResults = rerankedResults;
      if (scoreThreshold !== undefined) {
        filteredResults = rerankedResults.filter(r => r.score >= scoreThreshold);
        logger.debug(`Filtered ${rerankedResults.length - filteredResults.length} results below threshold ${scoreThreshold}`);
      }

      // Update ranks
      filteredResults.forEach((result, index) => {
        result.rank = index + 1;
      });

      const elapsedTime = Date.now() - startTime;
      logger.info(`Cross-encoder reranking complete: ${filteredResults.length} results in ${elapsedTime}ms`);

      return filteredResults;
    } catch (error) {
      logger.error('Cross-encoder reranking failed:', error);
      throw new RetrievalError(
        'Failed to rerank results with cross-encoder',
        { query, resultCount: results.length },
        error as Error
      );
    }
  }

  /**
   * Call Jina AI Reranker API
   */
  private async callRerankAPI(
    query: string,
    documents: string[],
    topK: number
  ): Promise<JinaRerankResponse['results']> {
    try {
      const response = await axios.post<JinaRerankResponse>(
        'https://api.jina.ai/v1/rerank',
        {
          model: this.model,
          query,
          documents,
          top_n: topK,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`,
          },
          timeout: 30000,
        }
      );

      return response.data.results;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new RetrievalError(
          `Jina AI Reranker API error: ${error.message}`,
          {
            status: error.response?.status,
            statusText: error.response?.statusText,
          },
          error
        );
      }
      throw error;
    }
  }
}

