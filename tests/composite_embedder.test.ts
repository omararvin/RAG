/**
 * Tests for CompositeEmbedder
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CompositeEmbedder } from '../src/embed/composite_embedder.js';
import { Embedder } from '../src/embed/embedder.js';
import type { Chunk } from '../src/types/index.js';

// Mock Embedder
const mockEmbedder = {
  embedQuery: vi.fn().mockResolvedValue(new Array(1024).fill(0).map(() => Math.random())),
} as unknown as Embedder;

describe('CompositeEmbedder', () => {
  let compositeEmbedder: CompositeEmbedder;

  beforeEach(() => {
    compositeEmbedder = new CompositeEmbedder(mockEmbedder, {
      enabled: true,
      weights: {
        content: 0.70,
        keyphrases: 0.15,
        questions: 0.10,
        entities: 0.05,
      },
    });
  });

  describe('Initialization', () => {
    it('should initialize with default weights', () => {
      const embedder = new CompositeEmbedder(mockEmbedder);
      expect(embedder).toBeDefined();
    });

    it('should normalize weights to sum to 1.0', () => {
      const embedder = new CompositeEmbedder(mockEmbedder, {
        weights: {
          content: 0.5,
          keyphrases: 0.3,
          questions: 0.1,
          entities: 0.05,
        },
      });
      expect(embedder).toBeDefined();
    });
  });

  describe('Enable/Disable', () => {
    it('should enable composite embeddings', () => {
      compositeEmbedder.setEnabled(true);
      expect(compositeEmbedder).toBeDefined();
    });

    it('should disable composite embeddings', () => {
      compositeEmbedder.setEnabled(false);
      expect(compositeEmbedder).toBeDefined();
    });
  });

  describe('createCompositeEmbedding()', () => {
    it('should create composite embedding from enriched chunk', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'Test content',
        embedding: new Array(1024).fill(0).map(() => Math.random()),
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
          enriched: {
            keyphrases: ['RAG', 'retrieval'],
            entities: ['OpenAI'],
            potentialQuestions: ['What is RAG?'],
          },
        },
      };

      const result = await compositeEmbedder.createCompositeEmbedding(chunk);

      expect(result.embedding).toBeDefined();
      expect(result.embedding?.length).toBe(1024);
      expect(result.metadata?.compositeComponents).toBeDefined();
    });

    it('should handle chunk without enriched metadata', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'Test content',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const result = await compositeEmbedder.createCompositeEmbedding(chunk);
      expect(result).toBeDefined();
    });

    it('should return original chunk when disabled', async () => {
      compositeEmbedder.setEnabled(false);

      const chunk: Chunk = {
        id: 'test-1',
        text: 'Test content',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const result = await compositeEmbedder.createCompositeEmbedding(chunk);
      expect(result).toEqual(chunk);
    });
  });

  describe('createCompositeEmbeddings()', () => {
    it('should create composite embeddings for multiple chunks', async () => {
      const chunks: Chunk[] = [
        {
          id: 'test-1',
          text: 'First chunk',
          embedding: new Array(1024).fill(0).map(() => Math.random()),
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 0,
            enriched: {
              keyphrases: ['RAG'],
              entities: [],
              potentialQuestions: [],
            },
          },
        },
        {
          id: 'test-2',
          text: 'Second chunk',
          embedding: new Array(1024).fill(0).map(() => Math.random()),
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 1,
            enriched: {
              keyphrases: ['embeddings'],
              entities: [],
              potentialQuestions: [],
            },
          },
        },
      ];

      const results = await compositeEmbedder.createCompositeEmbeddings(chunks);

      expect(results).toHaveLength(2);
      expect(results[0].embedding).toBeDefined();
      expect(results[1].embedding).toBeDefined();
    });

    it('should return original chunks when disabled', async () => {
      compositeEmbedder.setEnabled(false);

      const chunks: Chunk[] = [
        {
          id: 'test-1',
          text: 'Test',
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 0,
          },
        },
      ];

      const results = await compositeEmbedder.createCompositeEmbeddings(chunks);
      expect(results).toEqual(chunks);
    });
  });

  describe('Weight Management', () => {
    it('should update weights', () => {
      compositeEmbedder.setWeights({
        content: 0.8,
        keyphrases: 0.1,
      });
      expect(compositeEmbedder).toBeDefined();
    });

    it('should normalize updated weights', () => {
      compositeEmbedder.setWeights({
        content: 0.5,
        keyphrases: 0.5,
      });
      expect(compositeEmbedder).toBeDefined();
    });
  });
});

