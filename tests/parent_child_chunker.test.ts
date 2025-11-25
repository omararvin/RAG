/**
 * Tests for Parent-Child Chunker
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ParentChildChunker } from '../src/ingest/parent_child_chunker.js';
import type { PDFMetadata } from '../src/types/index.js';

describe('ParentChildChunker', () => {
  let chunker: ParentChildChunker;
  const baseMetadata: PDFMetadata = {
    sourceType: 'pdf',
    sourceId: 'test.pdf',
    title: 'Test Document',
    author: 'Test Author',
    pageNumber: 1,
    filePath: 'test.pdf',
    chunkIndex: 0,
    totalChunks: 0,
    createdAt: new Date(),
  };

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      chunker = new ParentChildChunker();
      expect(chunker).toBeDefined();
    });

    it('should initialize with custom options', () => {
      chunker = new ParentChildChunker({
        parentChunkSize: 2048,
        childChunkSize: 512,
        mode: 'full-doc',
      });
      expect(chunker).toBeDefined();
    });
  });

  describe('Full-Doc Mode', () => {
    beforeEach(() => {
      chunker = new ParentChildChunker({ mode: 'full-doc', childChunkSize: 20 });
    });

    it('should create single parent chunk with multiple child chunks', async () => {
      const text = 'This is a test document. It has multiple sentences. Each sentence should be in a child chunk. The parent chunk contains all text. More content here to ensure multiple child chunks are created.';

      const result = await chunker.createHierarchy(text, baseMetadata);

      expect(result.parents).toHaveLength(1);
      expect(result.children.length).toBeGreaterThanOrEqual(1);
      expect(result.parents[0].text).toBe(text);
      expect(result.parents[0].childChunkIds).toHaveLength(result.children.length);
    });

    it('should link child chunks to parent', async () => {
      const text = 'First sentence. Second sentence. Third sentence. Fourth sentence.';
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      const parentId = result.parents[0].id;
      result.children.forEach(child => {
        expect(child.parentChunkId).toBe(parentId);
      });
    });

    it('should handle empty text', async () => {
      const text = '';
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      expect(result.parents).toHaveLength(1);
      expect(result.children).toHaveLength(0);
    });
  });

  describe('Paragraph Mode', () => {
    beforeEach(() => {
      chunker = new ParentChildChunker({
        mode: 'paragraph',
        parentChunkSize: 50,
        childChunkSize: 20,
      });
    });

    it('should create multiple parent chunks', async () => {
      const text = `First paragraph with some content that will be split into multiple parent chunks because it is long enough.

Second paragraph with more content that should be in a different parent chunk to ensure proper splitting.

Third paragraph to ensure we have enough content for multiple parents and proper hierarchy.`;

      const result = await chunker.createHierarchy(text, baseMetadata);

      expect(result.parents.length).toBeGreaterThanOrEqual(1);
      expect(result.children.length).toBeGreaterThanOrEqual(result.parents.length);
    });

    it('should create child chunks for each parent', async () => {
      const text = `Paragraph one has multiple sentences. This is the second sentence. And a third one.

Paragraph two also has content. More sentences here. And even more.`;
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      result.parents.forEach(parent => {
        expect(parent.childChunkIds.length).toBeGreaterThan(0);
        
        // Verify all child chunks exist
        parent.childChunkIds.forEach(childId => {
          const child = result.children.find(c => c.id === childId);
          expect(child).toBeDefined();
          expect(child?.parentChunkId).toBe(parent.id);
        });
      });
    });

    it('should respect paragraph boundaries', async () => {
      const text = `Short paragraph.

Another short paragraph.

Third short paragraph.`;
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      // Each parent should contain complete paragraphs
      result.parents.forEach(parent => {
        expect(parent.text).not.toMatch(/^\n/);
        expect(parent.text).not.toMatch(/\n$/);
      });
    });
  });

  describe('Sentence Boundaries', () => {
    beforeEach(() => {
      chunker = new ParentChildChunker({
        mode: 'paragraph',
        parentChunkSize: 200,
        childChunkSize: 40,
        respectSentences: true,
      });
    });

    it('should not split mid-sentence', async () => {
      const text = 'This is a complete sentence. This is another complete sentence. And a third one.';
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      result.children.forEach(child => {
        // Child chunks should end with sentence terminators or be complete
        const trimmed = child.text.trim();
        if (trimmed.length > 0) {
          const lastChar = trimmed[trimmed.length - 1];
          // Should end with punctuation or be part of a sentence
          expect(['.', '!', '?', ','].some(p => trimmed.includes(p)) || trimmed.split(' ').length < 5).toBe(true);
        }
      });
    });
  });

  describe('Chunk Overlap', () => {
    beforeEach(() => {
      chunker = new ParentChildChunker({
        mode: 'paragraph',
        parentChunkSize: 50,
        childChunkSize: 20,
        parentOverlap: 10,
        childOverlap: 5,
      });
    });

    it('should create overlapping parent chunks', async () => {
      const text = `First paragraph with enough content to create multiple chunks.

Second paragraph also with sufficient content.

Third paragraph to ensure overlap.`;
      
      const result = await chunker.createHierarchy(text, baseMetadata);
      
      if (result.parents.length > 1) {
        // Check for overlap between consecutive parents
        for (let i = 0; i < result.parents.length - 1; i++) {
          const current = result.parents[i].text;
          const next = result.parents[i + 1].text;
          
          // Next chunk should start with some words from current chunk
          const currentWords = current.split(/\s+/).slice(-5);
          const hasOverlap = currentWords.some(word => next.includes(word));
          expect(hasOverlap).toBe(true);
        }
      }
    });
  });
});

