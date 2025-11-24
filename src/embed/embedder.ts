/**
 * Embedder - Generates embeddings using Jina AI embeddings-v3
 * Handles batching, caching, and rate limiting
 */

import axios from 'axios';
import type { Chunk, EmbeddingBatch } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { batchArray, retryWithBackoff, sleep } from '../utils/helpers.js';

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

  constructor() {
    this.apiKey = config.jina.apiKey;
    this.model = config.jina.embeddingModel;
    this.batchSize = config.processing.batchSize;
    this.embeddingCache = new Map();
  }

  /**
   * Generate embeddings for chunks
   */
  async embedChunks(chunks: Chunk[]): Promise<Chunk[]> {
    logger.info(`Generating embeddings for ${chunks.length} chunks`);

    // Extract texts and IDs
    const texts = chunks.map(c => c.text);
    const chunkIds = chunks.map(c => c.id);

    // Check cache first
    const uncachedIndices: number[] = [];
    const uncachedTexts: string[] = [];
    const uncachedIds: string[] = [];

    for (let i = 0; i < texts.length; i++) {
      const cached = this.embeddingCache.get(texts[i]);
      if (cached) {
        chunks[i].embedding = cached;
      } else {
        uncachedIndices.push(i);
        uncachedTexts.push(texts[i]);
        uncachedIds.push(chunkIds[i]);
      }
    }

    if (uncachedTexts.length === 0) {
      logger.info('All embeddings found in cache');
      return chunks;
    }

    logger.info(`Generating ${uncachedTexts.length} new embeddings (${texts.length - uncachedTexts.length} cached)`);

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

    logger.info(`Embeddings generated successfully`);
    return chunks;
  }

  /**
   * Generate embeddings for a batch of texts using Jina AI API
   */
  private async generateEmbeddings(texts: string[]): Promise<number[][]> {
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
  }

  /**
   * Generate embedding for a single query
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
   * Clear the embedding cache
   */
  clearCache(): void {
    this.embeddingCache.clear();
    logger.info('Embedding cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number } {
    return {
      size: this.embeddingCache.size,
      hitRate: 0, // TODO: Track hits/misses for accurate hit rate
    };
  }
}

