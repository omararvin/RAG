/**
 * Embedder - Generates embeddings using Jina AI embeddings-v3
 * Handles batching, caching, and rate limiting
 */

import axios, { AxiosError } from 'axios';
import type { Chunk, EmbeddingBatch } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { batchArray, retryWithBackoff, sleep } from '../utils/helpers.js';
import { EmbeddingError, APIError, RateLimitError } from '../utils/errors.js';
import { sparseEncoder } from './sparse_encoder.js';

interface JinaEmbeddingResponse {
  model: string;
  object: string;
  usage: {
    total_tokens: number;
    prompt_tokens: number;
  };
  data: Array<{
    object: string;
    index: number;
    embedding: number[];
  }>;
}

export class Embedder {
  private apiKey: string;
  private model: string;
  private batchSize: number;
  private embeddingCache: Map<string, number[]>;
  private cacheHits: number = 0;
  private cacheMisses: number = 0;

  constructor() {
    this.apiKey = config.jina.apiKey;
    this.model = config.jina.embeddingModel;
    this.batchSize = config.processing.batchSize;
    this.embeddingCache = new Map();
  }

  /**
   * Generate embeddings for chunks (both dense and sparse)
   */
  async embedChunks(chunks: Chunk[]): Promise<Chunk[]> {
    try {
      logger.info(`Generating embeddings for ${chunks.length} chunks`);

      if (chunks.length === 0) {
        return chunks;
      }

      // Extract texts and IDs
      const texts = chunks.map(c => c.text);
      const chunkIds = chunks.map(c => c.id);

      // Generate sparse vectors for all chunks (fast, local operation)
      logger.debug('Generating sparse vectors for BM25');
      const sparseVectors = sparseEncoder.encodeBatch(texts);
      for (let i = 0; i < chunks.length; i++) {
        chunks[i].sparseVector = sparseVectors[i];
      }

      // Check cache for dense embeddings
      const uncachedIndices: number[] = [];
      const uncachedTexts: string[] = [];
      const uncachedIds: string[] = [];

      for (let i = 0; i < texts.length; i++) {
        const cached = this.embeddingCache.get(texts[i]);
        if (cached) {
          chunks[i].embedding = cached;
          this.cacheHits++;
        } else {
          uncachedIndices.push(i);
          uncachedTexts.push(texts[i]);
          uncachedIds.push(chunkIds[i]);
          this.cacheMisses++;
        }
      }

      if (uncachedTexts.length === 0) {
        logger.info('All dense embeddings found in cache');
        return chunks;
      }

      logger.info(`Generating ${uncachedTexts.length} new dense embeddings (${texts.length - uncachedTexts.length} cached)`);

      // Batch the uncached texts
      const batches = batchArray(uncachedTexts, this.batchSize);
      const allEmbeddings: number[][] = [];

      for (let i = 0; i < batches.length; i++) {
        logger.debug(`Processing batch ${i + 1}/${batches.length}`);

        const batchEmbeddings = await retryWithBackoff(
          () => this.generateEmbeddings(batches[i]),
          3,
          1000
        );

        allEmbeddings.push(...batchEmbeddings);

        // Rate limiting: wait between batches
        if (i < batches.length - 1) {
          await sleep(100); // 100ms between batches
        }
      }

      // Assign embeddings to chunks and update cache
      for (let i = 0; i < uncachedIndices.length; i++) {
        const chunkIndex = uncachedIndices[i];
        const embedding = allEmbeddings[i];

        chunks[chunkIndex].embedding = embedding;
        this.embeddingCache.set(uncachedTexts[i], embedding);
      }

      logger.info(`Embeddings generated successfully (dense + sparse)`);
      return chunks;
    } catch (error) {
      logger.error('Failed to generate embeddings for chunks', error);
      throw new EmbeddingError(
        'Failed to generate embeddings for chunks',
        { chunkCount: chunks.length },
        error as Error
      );
    }
  }

  /**
   * Generate embeddings for a batch of texts using Jina AI API
   */
  private async generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      const response = await axios.post<JinaEmbeddingResponse>(
        'https://api.jina.ai/v1/embeddings',
        {
          model: this.model,
          input: texts,
          normalized: true, // L2 normalization for cosine similarity
          embedding_type: 'float',
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`,
          },
          timeout: 60000,
        }
      );

      // Sort by index to ensure correct order
      const sortedData = response.data.data.sort((a, b) => a.index - b.index);
      return sortedData.map(item => item.embedding);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;

        // Handle rate limiting
        if (axiosError.response?.status === 429) {
          const retryAfter = axiosError.response.headers['retry-after'];
          throw new RateLimitError(
            'Jina AI API rate limit exceeded',
            {
              retryAfter: retryAfter ? parseInt(retryAfter, 10) : undefined,
              service: 'Jina AI Embeddings',
              context: { batchSize: texts.length },
            }
          );
        }

        // Handle other API errors
        throw new APIError(
          `Jina AI API error: ${axiosError.message}`,
          {
            statusCode: axiosError.response?.status,
            service: 'Jina AI Embeddings',
            context: {
              batchSize: texts.length,
              responseData: axiosError.response?.data,
            },
            cause: error as Error,
          }
        );
      }

      // Handle other errors
      throw new EmbeddingError(
        'Failed to generate embeddings',
        { batchSize: texts.length },
        error as Error
      );
    }
  }

  /**
   * Generate embedding for a single query (dense only)
   */
  async embedQuery(query: string): Promise<number[]> {
    // Check cache
    const cached = this.embeddingCache.get(query);
    if (cached) {
      return cached;
    }

    const embeddings = await retryWithBackoff(
      () => this.generateEmbeddings([query]),
      3,
      1000
    );

    const embedding = embeddings[0];
    this.embeddingCache.set(query, embedding);

    return embedding;
  }

  /**
   * Generate sparse vector for a query
   */
  embedQuerySparse(query: string): { indices: number[]; values: number[] } {
    return sparseEncoder.encode(query);
  }

  /**
   * Clear the embedding cache
   */
  clearCache(): void {
    this.embeddingCache.clear();
    logger.info('Embedding cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number; hits: number; misses: number } {
    const totalRequests = this.cacheHits + this.cacheMisses;
    const hitRate = totalRequests > 0 ? this.cacheHits / totalRequests : 0;

    return {
      size: this.embeddingCache.size,
      hitRate,
      hits: this.cacheHits,
      misses: this.cacheMisses,
    };
  }
}

