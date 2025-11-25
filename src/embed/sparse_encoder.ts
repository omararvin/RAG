/**
 * Sparse Vector Encoder for BM25
 * Converts text to sparse vector representation for keyword-based search
 */

import type { SparseVector } from '../types/index.js';
import { logger } from '../utils/logger.js';

export class SparseEncoder {
  private vocabulary: Map<string, number> = new Map();
  private nextIndex: number = 0;

  /**
   * Tokenize text into words
   */
  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Remove punctuation
      .split(/\s+/)
      .filter(token => token.length > 2); // Remove short tokens
  }

  /**
   * Get or create index for a token
   */
  private getTokenIndex(token: string): number {
    if (!this.vocabulary.has(token)) {
      this.vocabulary.set(token, this.nextIndex++);
    }
    return this.vocabulary.get(token)!;
  }

  /**
   * Encode text to sparse vector
   * Returns indices and values for non-zero dimensions
   */
  encode(text: string): SparseVector {
    const tokens = this.tokenize(text);
    
    if (tokens.length === 0) {
      return { indices: [], values: [] };
    }

    // Count term frequencies
    const termFreqs = new Map<string, number>();
    for (const token of tokens) {
      termFreqs.set(token, (termFreqs.get(token) || 0) + 1);
    }

    // Convert to sparse vector format
    const indices: number[] = [];
    const values: number[] = [];

    for (const [token, freq] of termFreqs.entries()) {
      const index = this.getTokenIndex(token);
      indices.push(index);
      // Use term frequency as value (Qdrant will apply IDF)
      values.push(freq);
    }

    return { indices, values };
  }

  /**
   * Encode multiple texts in batch
   */
  encodeBatch(texts: string[]): SparseVector[] {
    return texts.map(text => this.encode(text));
  }

  /**
   * Get vocabulary statistics
   */
  getStats(): { vocabularySize: number } {
    return {
      vocabularySize: this.vocabulary.size,
    };
  }

  /**
   * Clear the vocabulary
   */
  clear(): void {
    this.vocabulary.clear();
    this.nextIndex = 0;
    logger.debug('Sparse encoder vocabulary cleared');
  }
}

// Singleton instance
export const sparseEncoder = new SparseEncoder();

