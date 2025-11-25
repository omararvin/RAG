/**
 * Tests for QueryDecomposer
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryDecomposer } from '../src/retrieve/query_decomposer.js';
import type { SearchResult } from '../src/types/index.js';

// Mock Anthropic
vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              complexity: 7,
              needsDecomposition: true,
              subQueries: [
                'What is RAG?',
                'How does retrieval work?',
                'What are the benefits?',
              ],
              strategy: 'parallel',
            }),
          },
        ],
      }),
    },
  })),
}));

describe('QueryDecomposer', () => {
  let decomposer: QueryDecomposer;

  beforeEach(() => {
    decomposer = new QueryDecomposer({
      enabled: true,
      maxSubQueries: 4,
      minComplexity: 5,
    });
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const defaultDecomposer = new QueryDecomposer();
      expect(defaultDecomposer).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const customDecomposer = new QueryDecomposer({
        enabled: true,
        maxSubQueries: 3,
        minComplexity: 6,
      });
      expect(customDecomposer).toBeDefined();
    });
  });

  describe('Enable/Disable', () => {
    it('should enable query decomposition', () => {
      decomposer.setEnabled(true);
      expect(decomposer).toBeDefined();
    });

    it('should disable query decomposition', () => {
      decomposer.setEnabled(false);
      expect(decomposer).toBeDefined();
    });
  });

  describe('decompose()', () => {
    it('should decompose complex query', async () => {
      const query = 'What is RAG and how does it improve LLM accuracy?';
      const result = await decomposer.decompose(query);

      expect(result.original).toBe(query);
      expect(result.subQueries.length).toBeGreaterThan(1);
      expect(result.needsDecomposition).toBe(true);
    });

    it('should return original query when disabled', async () => {
      decomposer.setEnabled(false);
      const query = 'Simple query';
      const result = await decomposer.decompose(query);

      expect(result.subQueries).toEqual([query]);
      expect(result.needsDecomposition).toBe(false);
    });

    it('should handle errors gracefully', async () => {
      const query = '';
      const result = await decomposer.decompose(query);

      expect(result.subQueries).toBeDefined();
      expect(result.subQueries.length).toBeGreaterThan(0);
    });
  });

  describe('mergeResults()', () => {
    it('should merge results from multiple sub-queries', () => {
      const results1: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-1',
            text: 'First result',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 0 },
          },
          score: 0.9,
        },
      ];

      const results2: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-2',
            text: 'Second result',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 1 },
          },
          score: 0.8,
        },
      ];

      const merged = decomposer.mergeResults([results1, results2]);

      expect(merged).toHaveLength(2);
      expect(merged[0].score).toBeGreaterThanOrEqual(merged[1].score);
    });

    it('should deduplicate results by chunk ID', () => {
      const results1: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-1',
            text: 'Result',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 0 },
          },
          score: 0.9,
        },
      ];

      const results2: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-1',
            text: 'Result',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 0 },
          },
          score: 0.85,
        },
      ];

      const merged = decomposer.mergeResults([results1, results2]);

      expect(merged).toHaveLength(1);
    });

    it('should handle empty result sets', () => {
      const merged = decomposer.mergeResults([[], []]);
      expect(merged).toHaveLength(0);
    });

    it('should sort merged results by score', () => {
      const results1: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-1',
            text: 'Low score',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 0 },
          },
          score: 0.5,
        },
      ];

      const results2: SearchResult[] = [
        {
          chunk: {
            id: 'chunk-2',
            text: 'High score',
            metadata: { sourceId: 'doc-1', sourceType: 'pdf', chunkIndex: 1 },
          },
          score: 0.9,
        },
      ];

      const merged = decomposer.mergeResults([results1, results2]);

      expect(merged[0].score).toBe(0.9);
      expect(merged[1].score).toBe(0.5);
    });
  });

  describe('Strategy Detection', () => {
    it('should detect parallel strategy', async () => {
      const query = 'What are the benefits of RAG?';
      const result = await decomposer.decompose(query);

      expect(result.strategy).toBe('parallel');
    });
  });
});

