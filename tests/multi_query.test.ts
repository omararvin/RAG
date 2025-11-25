/**
 * Tests for Multi-Query Retriever
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MultiQueryRetriever } from '../src/retrieve/multi_query_retriever.js';
import type { SearchResult } from '../src/types/index.js';

describe('MultiQueryRetriever', () => {
  let multiQueryRetriever: MultiQueryRetriever;

  beforeEach(() => {
    multiQueryRetriever = new MultiQueryRetriever(false);
  });

  describe('Initialization', () => {
    it('should initialize with disabled state by default', () => {
      expect(multiQueryRetriever.isEnabled()).toBe(false);
    });

    it('should initialize with enabled state when specified', () => {
      const enabled = new MultiQueryRetriever(true);
      expect(enabled.isEnabled()).toBe(true);
    });
  });

  describe('Enable/Disable', () => {
    it('should enable multi-query retrieval', () => {
      multiQueryRetriever.setEnabled(true);
      expect(multiQueryRetriever.isEnabled()).toBe(true);
    });

    it('should disable multi-query retrieval', () => {
      multiQueryRetriever.setEnabled(true);
      multiQueryRetriever.setEnabled(false);
      expect(multiQueryRetriever.isEnabled()).toBe(false);
    });
  });

  describe('Query Variation Generation', () => {
    it('should return original query when disabled', async () => {
      const result = await multiQueryRetriever.generateVariations('What is RAG?');
      
      expect(result.original).toBe('What is RAG?');
      expect(result.variations).toHaveLength(0);
      expect(result.allQueries).toEqual(['What is RAG?']);
    });

    it('should handle empty query gracefully', async () => {
      const result = await multiQueryRetriever.generateVariations('');
      
      expect(result.original).toBe('');
      expect(result.variations).toHaveLength(0);
      expect(result.allQueries).toEqual(['']);
    });
  });

  describe('Result Deduplication', () => {
    it('should remove exact duplicate results', () => {
      const results: SearchResult[] = [
        {
          chunk: {
            id: '1',
            text: 'RAG is a technique',
            metadata: { source: 'doc1' },
          },
          score: 0.9,
        },
        {
          chunk: {
            id: '2',
            text: 'RAG is a technique',
            metadata: { source: 'doc2' },
          },
          score: 0.85,
        },
        {
          chunk: {
            id: '3',
            text: 'Different content',
            metadata: { source: 'doc3' },
          },
          score: 0.8,
        },
      ];

      const deduplicated = multiQueryRetriever.deduplicateResults(results);
      
      expect(deduplicated).toHaveLength(2);
      expect(deduplicated[0].chunk.text).toBe('RAG is a technique');
      expect(deduplicated[1].chunk.text).toBe('Different content');
    });

    it('should handle empty results', () => {
      const results: SearchResult[] = [];
      const deduplicated = multiQueryRetriever.deduplicateResults(results);
      
      expect(deduplicated).toHaveLength(0);
    });

    it('should handle single result', () => {
      const results: SearchResult[] = [
        {
          chunk: {
            id: '1',
            text: 'RAG is a technique',
            metadata: { source: 'doc1' },
          },
          score: 0.9,
        },
      ];

      const deduplicated = multiQueryRetriever.deduplicateResults(results);
      
      expect(deduplicated).toHaveLength(1);
    });

    it('should preserve order of first occurrence', () => {
      const results: SearchResult[] = [
        {
          chunk: {
            id: '1',
            text: 'First',
            metadata: { source: 'doc1' },
          },
          score: 0.9,
        },
        {
          chunk: {
            id: '2',
            text: 'Second',
            metadata: { source: 'doc2' },
          },
          score: 0.85,
        },
        {
          chunk: {
            id: '3',
            text: 'First',
            metadata: { source: 'doc3' },
          },
          score: 0.8,
        },
      ];

      const deduplicated = multiQueryRetriever.deduplicateResults(results);
      
      expect(deduplicated).toHaveLength(2);
      expect(deduplicated[0].chunk.text).toBe('First');
      expect(deduplicated[0].chunk.id).toBe('1'); // First occurrence preserved
      expect(deduplicated[1].chunk.text).toBe('Second');
    });
  });
});

