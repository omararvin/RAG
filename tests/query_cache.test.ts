/**
 * Tests for QueryCache
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryCache } from '../src/retrieve/query_cache.js';
import type { SearchResult, RetrievalOptions } from '../src/types/index.js';

// Helper to create mock search results
function createMockResults(count: number): SearchResult[] {
  return Array.from({ length: count }, (_, i) => ({
    chunk: {
      id: `chunk-${i}`,
      text: `Sample text ${i}`,
      metadata: {
        sourceType: 'pdf' as const,
        sourceId: 'test.pdf',
        title: 'Test Document',
        chunkIndex: i,
        totalChunks: count,
        createdAt: new Date(),
        pageNumber: 1,
        filePath: '/test.pdf',
      },
    },
    score: 0.9 - i * 0.1,
  }));
}

// Helper to sleep
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

describe('QueryCache', () => {
  describe('Initialization', () => {
    it('should initialize with default config', () => {
      const cache = new QueryCache();
      const stats = cache.getStats();

      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
      expect(stats.size).toBe(0);
      expect(stats.maxSize).toBe(1000);
      expect(cache.isEnabled()).toBe(true);
    });

    it('should initialize with custom config', () => {
      const cache = new QueryCache({
        maxSize: 100,
        ttl: 5000,
        enabled: false,
      });

      const stats = cache.getStats();
      expect(stats.maxSize).toBe(100);
      expect(cache.isEnabled()).toBe(false);
    });
  });

  describe('Basic Caching', () => {
    let cache: QueryCache;
    let mockResults: SearchResult[];

    beforeEach(() => {
      cache = new QueryCache();
      mockResults = createMockResults(5);
    });

    it('should cache and retrieve results', () => {
      const query = 'test query';
      const options: RetrievalOptions = { topK: 5 };

      // First call - cache miss
      let cached = cache.get(query, options);
      expect(cached).toBeNull();

      // Set cache
      cache.set(query, options, mockResults);

      // Second call - cache hit
      cached = cache.get(query, options);
      expect(cached).toEqual(mockResults);
      expect(cached?.length).toBe(5);
    });

    it('should track cache hits and misses', () => {
      const query = 'test query';

      // Miss
      cache.get(query);
      expect(cache.getStats().misses).toBe(1);
      expect(cache.getStats().hits).toBe(0);

      // Set and hit
      cache.set(query, {}, mockResults);
      cache.get(query);
      expect(cache.getStats().hits).toBe(1);
      expect(cache.getStats().misses).toBe(1);
      expect(cache.getStats().hitRate).toBe(0.5);
    });

    it('should calculate hit rate correctly', () => {
      cache.set('query1', {}, mockResults);
      cache.set('query2', {}, mockResults);

      cache.get('query1'); // hit
      cache.get('query2'); // hit
      cache.get('query3'); // miss
      cache.get('query1'); // hit

      const stats = cache.getStats();
      expect(stats.hits).toBe(3);
      expect(stats.misses).toBe(1);
      expect(stats.hitRate).toBe(0.75);
    });
  });

  describe('Cache Key Generation', () => {
    let cache: QueryCache;
    let mockResults: SearchResult[];

    beforeEach(() => {
      cache = new QueryCache();
      mockResults = createMockResults(3);
    });

    it('should normalize queries (case-insensitive)', () => {
      cache.set('Test Query', {}, mockResults);

      const cached1 = cache.get('test query', {});
      const cached2 = cache.get('TEST QUERY', {});
      const cached3 = cache.get('Test Query', {});

      expect(cached1).toEqual(mockResults);
      expect(cached2).toEqual(mockResults);
      expect(cached3).toEqual(mockResults);
    });

    it('should consider options in cache key', () => {
      const query = 'test';

      cache.set(query, { topK: 5 }, mockResults);
      cache.set(query, { topK: 10 }, createMockResults(10));

      const cached5 = cache.get(query, { topK: 5 });
      const cached10 = cache.get(query, { topK: 10 });

      expect(cached5?.length).toBe(3);
      expect(cached10?.length).toBe(10);
    });

    it('should handle different source types', () => {
      const query = 'test';

      cache.set(query, { sourceTypes: ['pdf'] }, mockResults);
      cache.set(query, { sourceTypes: ['web'] }, createMockResults(2));

      const cachedPdf = cache.get(query, { sourceTypes: ['pdf'] });
      const cachedWeb = cache.get(query, { sourceTypes: ['web'] });

      expect(cachedPdf?.length).toBe(3);
      expect(cachedWeb?.length).toBe(2);
    });
  });

  describe('TTL (Time To Live)', () => {
    it('should expire entries after TTL', async () => {
      const cache = new QueryCache({ maxSize: 100, ttl: 100 }); // 100ms TTL
      const mockResults = createMockResults(3);

      cache.set('test', {}, mockResults);

      // Should be cached immediately
      let cached = cache.get('test', {});
      expect(cached).toEqual(mockResults);

      // Wait for expiration
      await sleep(150);

      // Should be expired
      cached = cache.get('test', {});
      expect(cached).toBeNull();
    });
  });

  describe('LRU Eviction', () => {
    it('should evict least recently used entries when at capacity', () => {
      const cache = new QueryCache({ maxSize: 3, ttl: 60000 });
      const mockResults = createMockResults(2);

      // Fill cache to capacity
      cache.set('query1', {}, mockResults);
      cache.set('query2', {}, mockResults);
      cache.set('query3', {}, mockResults);

      expect(cache.getStats().size).toBe(3);

      // Add one more - should evict query1 (least recently used)
      cache.set('query4', {}, mockResults);

      expect(cache.getStats().size).toBe(3);
      expect(cache.get('query1', {})).toBeNull(); // Evicted
      expect(cache.get('query2', {})).not.toBeNull();
      expect(cache.get('query3', {})).not.toBeNull();
      expect(cache.get('query4', {})).not.toBeNull();
    });

    it('should update access order on get', () => {
      const cache = new QueryCache({ maxSize: 3, ttl: 60000 });
      const mockResults = createMockResults(2);

      cache.set('query1', {}, mockResults);
      cache.set('query2', {}, mockResults);
      cache.set('query3', {}, mockResults);

      // Access query1 to make it most recently used
      cache.get('query1', {});

      // Add query4 - should evict query2 (now least recently used)
      cache.set('query4', {}, mockResults);

      expect(cache.get('query1', {})).not.toBeNull(); // Still cached
      expect(cache.get('query2', {})).toBeNull(); // Evicted
      expect(cache.get('query3', {})).not.toBeNull();
      expect(cache.get('query4', {})).not.toBeNull();
    });
  });

  describe('Cache Management', () => {
    let cache: QueryCache;
    let mockResults: SearchResult[];

    beforeEach(() => {
      cache = new QueryCache();
      mockResults = createMockResults(3);
    });

    it('should clear all entries', () => {
      cache.set('query1', {}, mockResults);
      cache.set('query2', {}, mockResults);
      cache.set('query3', {}, mockResults);

      expect(cache.getStats().size).toBe(3);

      cache.clear();

      expect(cache.getStats().size).toBe(0);
      expect(cache.getStats().hits).toBe(0);
      expect(cache.getStats().misses).toBe(0);
    });

    it('should enable and disable caching', () => {
      cache.setEnabled(false);
      expect(cache.isEnabled()).toBe(false);

      // Should not cache when disabled
      cache.set('query1', {}, mockResults);
      const cached = cache.get('query1', {});
      expect(cached).toBeNull();

      // Enable and try again
      cache.setEnabled(true);
      cache.set('query1', {}, mockResults);
      const cached2 = cache.get('query1', {});
      expect(cached2).toEqual(mockResults);
    });

    it('should return null when caching is disabled', () => {
      cache.set('query1', {}, mockResults);
      cache.setEnabled(false);

      const cached = cache.get('query1', {});
      expect(cached).toBeNull();
    });
  });

  describe('Edge Cases', () => {
    let cache: QueryCache;

    beforeEach(() => {
      cache = new QueryCache();
    });

    it('should handle empty query', () => {
      const mockResults = createMockResults(2);
      cache.set('', {}, mockResults);

      const cached = cache.get('', {});
      expect(cached).toEqual(mockResults);
    });

    it('should handle empty results', () => {
      cache.set('query', {}, []);

      const cached = cache.get('query', {});
      expect(cached).toEqual([]);
    });

    it('should handle whitespace in queries', () => {
      const mockResults = createMockResults(2);
      cache.set('  test query  ', {}, mockResults);

      const cached = cache.get('test query', {});
      expect(cached).toEqual(mockResults);
    });

    it('should handle complex options', () => {
      const mockResults = createMockResults(2);
      const options: RetrievalOptions = {
        topK: 10,
        sourceTypes: ['pdf', 'web'],
        specificSources: ['doc1.pdf', 'doc2.pdf'],
        dateRange: {
          start: new Date('2024-01-01'),
          end: new Date('2024-12-31'),
        },
      };

      cache.set('query', options, mockResults);
      const cached = cache.get('query', options);
      expect(cached).toEqual(mockResults);
    });
  });
});
