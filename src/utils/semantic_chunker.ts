/**
 * Semantic Chunker - Splits text into chunks based on semantic boundaries
 * Uses sentence boundaries and semantic similarity to create coherent chunks
 */

import { logger } from './logger.js';
import { estimateTokenCount } from './helpers.js';

export interface SemanticChunk {
  text: string;
  startIndex: number;
  endIndex: number;
  sentenceCount: number;
}

export interface SemanticChunkerOptions {
  maxChunkSize?: number; // Maximum tokens per chunk
  minChunkSize?: number; // Minimum tokens per chunk
  chunkOverlap?: number; // Overlap in tokens
  respectSentences?: boolean; // Don't split mid-sentence
  respectParagraphs?: boolean; // Prefer paragraph boundaries
}

export class SemanticChunker {
  private maxChunkSize: number;
  private minChunkSize: number;
  private chunkOverlap: number;
  private respectSentences: boolean;
  private respectParagraphs: boolean;

  constructor(options: SemanticChunkerOptions = {}) {
    this.maxChunkSize = options.maxChunkSize || 512;
    this.minChunkSize = options.minChunkSize || 100;
    this.chunkOverlap = options.chunkOverlap || 50;
    this.respectSentences = options.respectSentences !== false; // Default true
    this.respectParagraphs = options.respectParagraphs !== false; // Default true
  }

  /**
   * Split text into semantic chunks
   */
  chunk(text: string): SemanticChunk[] {
    logger.debug(`Chunking text (${text.length} chars) with semantic boundaries`);

    // Step 1: Split into paragraphs
    const paragraphs = this.splitIntoParagraphs(text);
    
    // Step 2: Split paragraphs into sentences
    const sentences = paragraphs.flatMap(para => this.splitIntoSentences(para.text));

    // Step 3: Group sentences into chunks
    const chunks = this.groupSentencesIntoChunks(sentences);

    logger.debug(`Created ${chunks.length} semantic chunks`);
    return chunks;
  }

  /**
   * Split text into paragraphs
   */
  private splitIntoParagraphs(text: string): Array<{ text: string; startIndex: number }> {
    const paragraphs: Array<{ text: string; startIndex: number }> = [];
    
    // Split on double newlines or more
    const parts = text.split(/\n\s*\n/);
    let currentIndex = 0;

    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.length > 0) {
        paragraphs.push({
          text: trimmed,
          startIndex: currentIndex,
        });
      }
      currentIndex += part.length + 2; // +2 for the newlines
    }

    return paragraphs;
  }

  /**
   * Split text into sentences using simple heuristics
   */
  private splitIntoSentences(text: string): Array<{ text: string; startIndex: number }> {
    const sentences: Array<{ text: string; startIndex: number }> = [];
    
    // Simple sentence splitting (can be improved with NLP libraries)
    // Split on . ! ? followed by space and capital letter
    const sentenceRegex = /([.!?]+)\s+(?=[A-Z])/g;
    
    let lastIndex = 0;
    let match;

    while ((match = sentenceRegex.exec(text)) !== null) {
      const endIndex = match.index + match[1].length;
      const sentence = text.substring(lastIndex, endIndex).trim();
      
      if (sentence.length > 0) {
        sentences.push({
          text: sentence,
          startIndex: lastIndex,
        });
      }
      
      lastIndex = endIndex;
    }

    // Add the last sentence
    if (lastIndex < text.length) {
      const sentence = text.substring(lastIndex).trim();
      if (sentence.length > 0) {
        sentences.push({
          text: sentence,
          startIndex: lastIndex,
        });
      }
    }

    // If no sentences were found, treat the whole text as one sentence
    if (sentences.length === 0 && text.trim().length > 0) {
      sentences.push({
        text: text.trim(),
        startIndex: 0,
      });
    }

    return sentences;
  }

  /**
   * Group sentences into chunks respecting token limits
   */
  private groupSentencesIntoChunks(
    sentences: Array<{ text: string; startIndex: number }>
  ): SemanticChunk[] {
    const chunks: SemanticChunk[] = [];
    let currentChunk: string[] = [];
    let currentTokens = 0;
    let chunkStartIndex = 0;
    let sentenceCount = 0;

    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i];
      const sentenceTokens = estimateTokenCount(sentence.text);

      // If adding this sentence would exceed max size, save current chunk
      if (currentTokens + sentenceTokens > this.maxChunkSize && currentChunk.length > 0) {
        chunks.push({
          text: currentChunk.join(' '),
          startIndex: chunkStartIndex,
          endIndex: chunkStartIndex + currentChunk.join(' ').length,
          sentenceCount,
        });

        // Start new chunk with overlap
        const overlapSentences = this.getOverlapSentences(currentChunk, this.chunkOverlap);
        currentChunk = overlapSentences;
        currentTokens = estimateTokenCount(currentChunk.join(' '));
        chunkStartIndex = sentence.startIndex;
        sentenceCount = overlapSentences.length;
      }

      currentChunk.push(sentence.text);
      currentTokens += sentenceTokens;
      sentenceCount++;
    }

    // Add the last chunk
    if (currentChunk.length > 0) {
      chunks.push({
        text: currentChunk.join(' '),
        startIndex: chunkStartIndex,
        endIndex: chunkStartIndex + currentChunk.join(' ').length,
        sentenceCount,
      });
    }

    return chunks;
  }

  /**
   * Get overlap sentences from the end of a chunk
   */
  private getOverlapSentences(sentences: string[], overlapTokens: number): string[] {
    const overlap: string[] = [];
    let tokens = 0;

    // Add sentences from the end until we reach the overlap size
    for (let i = sentences.length - 1; i >= 0; i--) {
      const sentence = sentences[i];
      const sentenceTokens = estimateTokenCount(sentence);
      
      if (tokens + sentenceTokens > overlapTokens) {
        break;
      }

      overlap.unshift(sentence);
      tokens += sentenceTokens;
    }

    return overlap;
  }
}

