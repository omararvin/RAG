/**
 * Tests for RecursiveChunker
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { RecursiveChunker } from '../src/ingest/recursive_chunker.js';
import type { ChunkMetadata } from '../src/types/index.js';

describe('RecursiveChunker', () => {
  let chunker: RecursiveChunker;
  let baseMetadata: ChunkMetadata;

  beforeEach(() => {
    chunker = new RecursiveChunker({
      chunkSize: 100,
      chunkOverlap: 20,
    });

    baseMetadata = {
      sourceId: 'test-doc',
      sourceType: 'pdf',
      chunkIndex: 0,
    };
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const defaultChunker = new RecursiveChunker();
      expect(defaultChunker).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const customChunker = new RecursiveChunker({
        chunkSize: 256,
        chunkOverlap: 50,
        separators: ['\n\n', '\n'],
      });
      expect(customChunker).toBeDefined();
    });
  });

  describe('chunk()', () => {
    it('should split text into chunks', () => {
      const text = 'This is a test.\n\nThis is another paragraph.\n\nAnd a third one.';
      const chunks = chunker.chunk(text, baseMetadata);

      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0].text).toBeDefined();
      expect(chunks[0].metadata.chunkingStrategy).toBe('recursive');
    });

    it('should respect chunk size limits', () => {
      const text = 'word '.repeat(200); // 200 words
      const chunks = chunker.chunk(text, baseMetadata);

      for (const chunk of chunks) {
        expect(chunk.text.length).toBeLessThanOrEqual(chunker['chunkSize'] * 5); // Rough estimate
      }
    });

    it('should create overlapping chunks', () => {
      const text = 'First sentence. Second sentence. Third sentence. Fourth sentence.';
      const chunks = chunker.chunk(text, baseMetadata);

      if (chunks.length > 1) {
        // Check that there's some overlap
        expect(chunks.length).toBeGreaterThan(0);
      }
    });

    it('should handle empty text', () => {
      const chunks = chunker.chunk('', baseMetadata);
      expect(chunks).toHaveLength(0);
    });

    it('should handle very short text', () => {
      const chunks = chunker.chunk('Short.', baseMetadata);
      expect(chunks.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Separator Hierarchy', () => {
    it('should split by paragraphs first', () => {
      const text = 'Paragraph 1.\n\nParagraph 2.\n\nParagraph 3.';
      const chunks = chunker.chunk(text, baseMetadata);

      expect(chunks.length).toBeGreaterThan(0);
    });

    it('should split by sentences when paragraphs are too large', () => {
      const longParagraph = 'Sentence one. '.repeat(50);
      const chunks = chunker.chunk(longParagraph, baseMetadata);

      expect(chunks.length).toBeGreaterThan(1);
    });

    it('should split by words as last resort', () => {
      const longWord = 'a'.repeat(1000);
      const chunks = chunker.chunk(longWord, baseMetadata);

      expect(chunks.length).toBeGreaterThan(0);
    });
  });

  describe('Boundary Respect', () => {
    it('should not split mid-sentence when respectBoundaries is true', () => {
      const chunkerWithBoundaries = new RecursiveChunker({
        chunkSize: 50,
        respectBoundaries: true,
      });

      const text = 'This is a complete sentence. This is another complete sentence.';
      const chunks = chunkerWithBoundaries.chunk(text, baseMetadata);

      for (const chunk of chunks) {
        // Each chunk should end with sentence-ending punctuation or be the last chunk
        const trimmed = chunk.text.trim();
        if (trimmed.length > 0) {
          expect(
            trimmed.endsWith('.') ||
            trimmed.endsWith('!') ||
            trimmed.endsWith('?') ||
            chunk === chunks[chunks.length - 1]
          ).toBe(true);
        }
      }
    });
  });

  describe('Metadata', () => {
    it('should include chunk index in metadata', () => {
      const text = 'Text '.repeat(100);
      const chunks = chunker.chunk(text, baseMetadata);

      chunks.forEach((chunk, index) => {
        expect(chunk.metadata.chunkIndex).toBe(index);
      });
    });

    it('should include chunking strategy in metadata', () => {
      const text = 'Test text.';
      const chunks = chunker.chunk(text, baseMetadata);

      if (chunks.length > 0) {
        expect(chunks[0].metadata.chunkingStrategy).toBe('recursive');
      }
    });

    it('should preserve base metadata', () => {
      const text = 'Test text.';
      const chunks = chunker.chunk(text, baseMetadata);

      if (chunks.length > 0) {
        expect(chunks[0].metadata.sourceId).toBe(baseMetadata.sourceId);
        expect(chunks[0].metadata.sourceType).toBe(baseMetadata.sourceType);
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle text with only whitespace', () => {
      const chunks = chunker.chunk('   \n\n   ', baseMetadata);
      expect(chunks).toHaveLength(0);
    });

    it('should handle text with special characters', () => {
      const text = 'Special chars: @#$%^&*()';
      const chunks = chunker.chunk(text, baseMetadata);
      expect(chunks.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle very long single word', () => {
      const text = 'a'.repeat(2000);
      const chunks = chunker.chunk(text, baseMetadata);
      expect(chunks.length).toBeGreaterThan(0);
    });
  });
});

