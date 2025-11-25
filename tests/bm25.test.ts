/**
 * Unit tests for BM25 implementation
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { BM25 } from '../src/retrieve/bm25.js';

describe('BM25', () => {
  let bm25: BM25;

  beforeEach(() => {
    bm25 = new BM25();
  });

  describe('Initialization', () => {
    it('should initialize with default parameters', () => {
      const stats = bm25.getStats();
      expect(stats.documentCount).toBe(0);
      expect(stats.avgDocLength).toBe(0);
      expect(stats.vocabularySize).toBe(0);
    });

    it('should accept custom k1 and b parameters', () => {
      const customBM25 = new BM25(2.0, 0.5);
      expect(customBM25).toBeDefined();
    });
  });

  describe('Document Indexing', () => {
    it('should index documents correctly', () => {
      const docs = [
        { id: '1', text: 'The quick brown fox jumps over the lazy dog' },
        { id: '2', text: 'A fast brown fox leaps over a sleepy dog' },
        { id: '3', text: 'The lazy cat sleeps all day' },
      ];

      bm25.addDocuments(docs);

      const stats = bm25.getStats();
      expect(stats.documentCount).toBe(3);
      expect(stats.avgDocLength).toBeGreaterThan(0);
      expect(stats.vocabularySize).toBeGreaterThan(0);
    });

    it('should handle empty document list', () => {
      bm25.addDocuments([]);
      const stats = bm25.getStats();
      expect(stats.documentCount).toBe(0);
    });

    it('should update index when adding new documents', () => {
      bm25.addDocuments([{ id: '1', text: 'First document' }]);
      expect(bm25.getStats().documentCount).toBe(1);

      bm25.addDocuments([
        { id: '2', text: 'Second document' },
        { id: '3', text: 'Third document' },
      ]);
      expect(bm25.getStats().documentCount).toBe(2); // Replaces previous index
    });
  });

  describe('Search', () => {
    beforeEach(() => {
      const docs = [
        { id: '1', text: 'Retrieval augmented generation improves language models' },
        { id: '2', text: 'Vector databases store embeddings for semantic search' },
        { id: '3', text: 'BM25 is a keyword-based ranking algorithm' },
        { id: '4', text: 'Hybrid search combines vector and keyword search' },
        { id: '5', text: 'Language models generate text based on context' },
      ];
      bm25.addDocuments(docs);
    });

    it('should return relevant results for a query', () => {
      const results = bm25.search('vector search', 5);
      
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBeDefined();
      expect(results[0].score).toBeGreaterThan(0);
    });

    it('should rank results by relevance', () => {
      const results = bm25.search('vector search embeddings', 5);
      
      // Results should be sorted by score (descending)
      for (let i = 0; i < results.length - 1; i++) {
        expect(results[i].score).toBeGreaterThanOrEqual(results[i + 1].score);
      }
    });

    it('should return top K results', () => {
      const results = bm25.search('language models', 2);
      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should handle queries with no matches', () => {
      const results = bm25.search('nonexistent query terms xyz', 5);
      expect(results.length).toBe(0);
    });

    it('should handle empty queries', () => {
      const results = bm25.search('', 5);
      expect(results.length).toBe(0);
    });

    it('should handle queries with only short tokens', () => {
      const results = bm25.search('a an the', 5);
      expect(results.length).toBe(0);
    });

    it('should be case-insensitive', () => {
      const results1 = bm25.search('VECTOR SEARCH', 5);
      const results2 = bm25.search('vector search', 5);
      
      expect(results1.length).toBe(results2.length);
      if (results1.length > 0 && results2.length > 0) {
        expect(results1[0].id).toBe(results2[0].id);
      }
    });

    it('should handle punctuation correctly', () => {
      const results = bm25.search('vector, search!', 5);
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('Clear', () => {
    it('should clear the index', () => {
      bm25.addDocuments([
        { id: '1', text: 'Document one' },
        { id: '2', text: 'Document two' },
      ]);

      expect(bm25.getStats().documentCount).toBe(2);

      bm25.clear();

      const stats = bm25.getStats();
      expect(stats.documentCount).toBe(0);
      expect(stats.avgDocLength).toBe(0);
      expect(stats.vocabularySize).toBe(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle documents with special characters', () => {
      bm25.addDocuments([
        { id: '1', text: 'Hello @world! #test $money' },
      ]);

      const results = bm25.search('hello world test money', 5);
      expect(results.length).toBeGreaterThan(0);
    });

    it('should handle very long documents', () => {
      const longText = 'word '.repeat(1000);
      bm25.addDocuments([{ id: '1', text: longText }]);

      const stats = bm25.getStats();
      expect(stats.documentCount).toBe(1);
      expect(stats.avgDocLength).toBeGreaterThan(100);
    });

    it('should handle documents with repeated words', () => {
      bm25.addDocuments([
        { id: '1', text: 'test test test test test' },
      ]);

      const results = bm25.search('test', 5);
      expect(results.length).toBe(1);
      expect(results[0].score).toBeGreaterThan(0);
    });
  });
});

