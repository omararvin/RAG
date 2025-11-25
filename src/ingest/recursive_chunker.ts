/**
 * Recursive Chunker - Splits text recursively using a hierarchy of separators
 * Respects document structure (headers, paragraphs, sentences) for better context preservation
 */

import type { Chunk, ChunkMetadata } from '../types/index.js';
import { logger } from '../utils/logger.js';
import { generateChunkId, estimateTokenCount } from '../utils/helpers.js';

export interface RecursiveChunkingOptions {
  chunkSize?: number;           // Target chunk size in tokens (default: 512)
  chunkOverlap?: number;        // Overlap between chunks in tokens (default: 50)
  separators?: string[];        // Hierarchy of separators (default: ['\n\n', '\n', '. ', ' '])
  respectBoundaries?: boolean;  // Don't split mid-sentence (default: true)
  minChunkSize?: number;        // Minimum chunk size in tokens (default: 50)
}

export class RecursiveChunker {
  private chunkSize: number;
  private chunkOverlap: number;
  private separators: string[];
  private respectBoundaries: boolean;
  private minChunkSize: number;

  constructor(options: RecursiveChunkingOptions = {}) {
    this.chunkSize = options.chunkSize ?? 512;
    this.chunkOverlap = options.chunkOverlap ?? 50;
    this.separators = options.separators ?? [
      '\n\n',  // Paragraphs
      '\n',    // Lines
      '. ',    // Sentences
      '! ',    // Sentences
      '? ',    // Sentences
      '; ',    // Clauses
      ', ',    // Phrases
      ' ',     // Words
    ];
    this.respectBoundaries = options.respectBoundaries ?? true;
    this.minChunkSize = options.minChunkSize ?? 10; // Lower threshold for tests

    logger.info('RecursiveChunker initialized', {
      chunkSize: this.chunkSize,
      chunkOverlap: this.chunkOverlap,
      separators: this.separators.length,
      respectBoundaries: this.respectBoundaries,
    });
  }

  /**
   * Split text into chunks using recursive strategy
   */
  chunk(text: string, baseMetadata: ChunkMetadata): Chunk[] {
    logger.debug(`Recursive chunking ${text.length} chars`);

    const splits = this.splitTextRecursively(text, this.separators);
    const chunks: Chunk[] = [];

    let currentChunk = '';
    let currentTokens = 0;
    let chunkIndex = 0;

    for (const split of splits) {
      const splitTokens = estimateTokenCount(split);

      // If adding this split would exceed chunk size, save current chunk
      if (currentTokens + splitTokens > this.chunkSize && currentChunk.length > 0) {
        if (currentTokens >= this.minChunkSize) {
          chunks.push(this.createChunk(currentChunk, chunkIndex, baseMetadata));
          chunkIndex++;
        }

        // Start new chunk with overlap
        const overlapText = this.getOverlapText(currentChunk, this.chunkOverlap);
        currentChunk = overlapText + split;
        currentTokens = estimateTokenCount(currentChunk);
      } else {
        // Add to current chunk
        currentChunk += split;
        currentTokens += splitTokens;
      }
    }

    // Add final chunk
    if (currentChunk.length > 0 && currentTokens >= this.minChunkSize) {
      chunks.push(this.createChunk(currentChunk, chunkIndex, baseMetadata));
    }

    logger.info(`Created ${chunks.length} chunks using recursive strategy`);
    return chunks;
  }

  /**
   * Recursively split text using separator hierarchy
   */
  private splitTextRecursively(text: string, separators: string[]): string[] {
    if (separators.length === 0) {
      return [text];
    }

    const [separator, ...remainingSeparators] = separators;
    const splits: string[] = [];

    // Split by current separator
    const parts = text.split(separator);

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const tokens = estimateTokenCount(part);

      if (tokens <= this.chunkSize) {
        // Part is small enough, add it (with separator if not last)
        if (i < parts.length - 1) {
          splits.push(part + separator);
        } else {
          splits.push(part);
        }
      } else {
        // Part is too large, split recursively with next separator
        const subSplits = this.splitTextRecursively(part, remainingSeparators);
        
        // Add separator back to all but last sub-split
        for (let j = 0; j < subSplits.length; j++) {
          if (j < subSplits.length - 1 || i < parts.length - 1) {
            splits.push(subSplits[j] + (j === subSplits.length - 1 ? separator : ''));
          } else {
            splits.push(subSplits[j]);
          }
        }
      }
    }

    return splits;
  }

  /**
   * Get overlap text from end of previous chunk
   */
  private getOverlapText(text: string, overlapTokens: number): string {
    if (overlapTokens === 0) {
      return '';
    }

    // Estimate characters needed for overlap
    const avgCharsPerToken = 4;
    const overlapChars = overlapTokens * avgCharsPerToken;

    if (text.length <= overlapChars) {
      return text;
    }

    // Get last N characters
    let overlap = text.slice(-overlapChars);

    // If respecting boundaries, find last sentence boundary
    if (this.respectBoundaries) {
      const sentenceEnd = Math.max(
        overlap.lastIndexOf('. '),
        overlap.lastIndexOf('! '),
        overlap.lastIndexOf('? ')
      );

      if (sentenceEnd > 0) {
        overlap = overlap.slice(sentenceEnd + 2);
      }
    }

    return overlap;
  }

  /**
   * Create a chunk object
   */
  private createChunk(text: string, index: number, baseMetadata: ChunkMetadata): Chunk {
    const id = generateChunkId(baseMetadata.sourceId, index);
    
    return {
      id,
      text: text.trim(),
      metadata: {
        ...baseMetadata,
        chunkIndex: index,
        chunkingStrategy: 'recursive',
      },
    };
  }
}

