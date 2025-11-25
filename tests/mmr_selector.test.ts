/**
 * Unit tests for MMR Selector
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { MMRSelector } from '../src/retrieve/mmr_selector.js';
import type { SearchResult } from '../src/types/index.js';

describe('MMRSelector', () => {
  let mmrSelector: MMRSelector;

  // Helper function to create mock search results
  const createMockResult = (
    id: string,
    score: number,
    embedding: number[]
  ): SearchResult => ({
    chunk: {
      id,
      text: `Document ${id}`,
      metadata: { source: 'test', sourceType: 'pdf' },
      embedding,
    },
    score,
  });

  describe('Initialization', () => {
    it('should initialize with disabled state by default', () => {
      mmrSelector = new MMRSelector();
      expect(mmrSelector.isEnabled()).toBe(false);
    });

    it('should initialize with enabled state when specified', () => {
      mmrSelector = new MMRSelector(true);
      expect(mmrSelector.isEnabled()).toBe(true);
    });
  });

  describe('Enable/Disable', () => {
    beforeEach(() => {
      mmrSelector = new MMRSelector();
    });

    it('should enable MMR selection', () => {
      mmrSelector.setEnabled(true);
      expect(mmrSelector.isEnabled()).toBe(true);
    });

    it('should disable MMR selection', () => {
      mmrSelector.setEnabled(true);
      mmrSelector.setEnabled(false);
      expect(mmrSelector.isEnabled()).toBe(false);
    });
  });

  describe('Selection', () => {
    beforeEach(() => {
      mmrSelector = new MMRSelector(true);
    });

    it('should return original results when disabled', () => {
      mmrSelector.setEnabled(false);
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.8, [0.8, 0.2, 0]),
      ];

      const selected = mmrSelector.select(query, results);
      expect(selected).toEqual(results);
    });

    it('should return empty array for empty input', () => {
      const query = [1, 0, 0];
      const results: SearchResult[] = [];

      const selected = mmrSelector.select(query, results);
      expect(selected).toEqual([]);
    });

    it('should return single result unchanged', () => {
      const query = [1, 0, 0];
      const results = [createMockResult('1', 0.9, [0.9, 0.1, 0])];

      const selected = mmrSelector.select(query, results);
      expect(selected).toEqual(results);
    });

    it('should select diverse results with balanced lambda', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),   // Most relevant, similar to query
        createMockResult('2', 0.85, [0.88, 0.12, 0]), // Very similar to #1
        createMockResult('3', 0.8, [0.5, 0.5, 0]),   // Different from #1
        createMockResult('4', 0.75, [0.3, 0.7, 0]),  // Very different
      ];

      const selected = mmrSelector.select(query, results, { lambda: 0.5, topK: 3 });

      expect(selected).toHaveLength(3);
      expect(selected[0].chunk.id).toBe('1'); // Most relevant always first
      // Should prefer diverse documents over similar ones
      expect(selected.map(r => r.chunk.id)).toContain('3'); // Should include diverse doc
    });

    it('should prioritize relevance with high lambda', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.85, [0.88, 0.12, 0]),
        createMockResult('3', 0.8, [0.5, 0.5, 0]),
      ];

      const selected = mmrSelector.select(query, results, { lambda: 0.9, topK: 2 });

      expect(selected).toHaveLength(2);
      expect(selected[0].chunk.id).toBe('1');
      expect(selected[1].chunk.id).toBe('2'); // High lambda prefers relevance
    });

    it('should prioritize diversity with low lambda', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.85, [0.88, 0.12, 0]), // Very similar to #1
        createMockResult('3', 0.8, [0.5, 0.5, 0]),   // Different from #1
      ];

      const selected = mmrSelector.select(query, results, { lambda: 0.1, topK: 2 });

      expect(selected).toHaveLength(2);
      expect(selected[0].chunk.id).toBe('1');
      expect(selected[1].chunk.id).toBe('3'); // Low lambda prefers diversity
    });

    it('should respect topK parameter', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.8, [0.8, 0.2, 0]),
        createMockResult('3', 0.7, [0.7, 0.3, 0]),
        createMockResult('4', 0.6, [0.6, 0.4, 0]),
      ];

      const selected = mmrSelector.select(query, results, { topK: 2 });
      expect(selected).toHaveLength(2);
    });

    it('should handle invalid lambda gracefully', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.8, [0.8, 0.2, 0]),
      ];

      // Invalid lambda (> 1)
      const selected1 = mmrSelector.select(query, results, { lambda: 1.5, topK: 2 });
      expect(selected1).toHaveLength(2);

      // Invalid lambda (< 0)
      const selected2 = mmrSelector.select(query, results, { lambda: -0.5, topK: 2 });
      expect(selected2).toHaveLength(2);
    });

    it('should handle results without embeddings', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, []),
        createMockResult('2', 0.8, []),
      ];

      const selected = mmrSelector.select(query, results, { topK: 2 });
      expect(selected).toHaveLength(2);
    });
  });

  describe('Edge Cases', () => {
    beforeEach(() => {
      mmrSelector = new MMRSelector(true);
    });

    it('should handle topK larger than results length', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.8, [0.8, 0.2, 0]),
      ];

      const selected = mmrSelector.select(query, results, { topK: 10 });
      expect(selected).toHaveLength(2);
    });

    it('should handle identical embeddings', () => {
      const query = [1, 0, 0];
      const results = [
        createMockResult('1', 0.9, [0.9, 0.1, 0]),
        createMockResult('2', 0.8, [0.9, 0.1, 0]), // Same embedding
        createMockResult('3', 0.7, [0.9, 0.1, 0]), // Same embedding
      ];

      const selected = mmrSelector.select(query, results, { topK: 3 });
      expect(selected).toHaveLength(3);
    });
  });
});

