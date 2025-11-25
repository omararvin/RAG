/**
 * Contextual Compressor - Filters retrieved chunks to keep only relevant content
 * Uses LLM to extract relevant sentences/paragraphs from retrieved chunks
 * This reduces token usage and improves answer quality
 */

import Anthropic from '@anthropic-ai/sdk';
import type { SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { RetrievalError } from '../utils/errors.js';

export interface CompressionOptions {
  maxTokensPerChunk?: number;
  compressionRatio?: number; // Target compression ratio (0-1)
  enabled?: boolean;
}

export class ContextualCompressor {
  private anthropic: Anthropic;
  private model: string;
  private enabled: boolean;

  constructor(enabled: boolean = true) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = config.anthropic.model;
    this.enabled = enabled;
  }

  /**
   * Compress retrieved chunks by extracting only relevant content
   */
  async compress(
    query: string,
    results: SearchResult[],
    options: CompressionOptions = {}
  ): Promise<SearchResult[]> {
    if (!this.enabled || results.length === 0) {
      return results;
    }

    const startTime = Date.now();

    try {
      logger.info(`Compressing ${results.length} chunks for query: "${query}"`);

      // Compress each chunk
      const compressedResults = await Promise.all(
        results.map(async (result, index) => {
          try {
            const compressedText = await this.compressChunk(
              query,
              result.chunk.text,
              options
            );

            // If compression failed or returned empty, keep original
            if (!compressedText || compressedText.trim().length === 0) {
              logger.warn(`Compression failed for chunk ${index}, keeping original`);
              return result;
            }

            // Calculate compression ratio
            const originalLength = result.chunk.text.length;
            const compressedLength = compressedText.length;
            const ratio = compressedLength / originalLength;

            logger.debug(
              `Chunk ${index} compressed: ${originalLength} → ${compressedLength} chars (${(ratio * 100).toFixed(1)}%)`
            );

            return {
              ...result,
              chunk: {
                ...result.chunk,
                text: compressedText,
              },
            };
          } catch (error) {
            logger.warn(`Error compressing chunk ${index}, keeping original:`, error);
            return result;
          }
        })
      );

      const compressionTime = Date.now() - startTime;
      logger.info(`Compression complete in ${compressionTime}ms`);

      return compressedResults;
    } catch (error) {
      logger.error('Contextual compression failed, returning original results:', error);
      return results;
    }
  }

  /**
   * Compress a single chunk by extracting relevant content
   */
  private async compressChunk(
    query: string,
    text: string,
    options: CompressionOptions
  ): Promise<string> {
    const prompt = `Given the following query and text chunk, extract ONLY the sentences or paragraphs that are directly relevant to answering the query. Remove any irrelevant content.

Query: ${query}

Text:
${text}

Instructions:
- Extract only content that helps answer the query
- Maintain the original wording and order
- Keep complete sentences (don't cut mid-sentence)
- If the entire chunk is relevant, return it as-is
- If nothing is relevant, return "NOT_RELEVANT"

Relevant content:`;

    try {
      const response = await retryWithBackoff(
        async () => {
          const result = await this.anthropic.messages.create({
            model: this.model,
            max_tokens: options.maxTokensPerChunk || 1000,
            temperature: 0,
            messages: [
              {
                role: 'user',
                content: prompt,
              },
            ],
          });

          return result;
        },
        2,
        1000
      );

      const content = response.content[0].type === 'text' ? response.content[0].text : '';
      
      // If marked as not relevant, return empty string
      if (content.trim() === 'NOT_RELEVANT') {
        return '';
      }

      return content.trim();
    } catch (error) {
      throw new RetrievalError(
        'Failed to compress chunk',
        { query, textLength: text.length },
        error as Error
      );
    }
  }

  /**
   * Enable or disable contextual compression
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Contextual compression ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if contextual compression is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }
}

