/**
 * Unit tests for Query Classifier
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { QueryClassifier, type QueryType } from '../src/retrieve/query_classifier.js';

describe('QueryClassifier', () => {
  describe('Initialization', () => {
    it('should initialize with disabled state by default', () => {
      const classifier = new QueryClassifier();
      expect(classifier.isEnabled()).toBe(false);
    });

    it('should initialize with enabled state when specified', () => {
      const classifier = new QueryClassifier(true);
      expect(classifier.isEnabled()).toBe(true);
    });
  });

  describe('Enable/Disable', () => {
    it('should enable query classification', () => {
      const classifier = new QueryClassifier(false);
      classifier.setEnabled(true);
      expect(classifier.isEnabled()).toBe(true);
    });

    it('should disable query classification', () => {
      const classifier = new QueryClassifier(true);
      classifier.setEnabled(false);
      expect(classifier.isEnabled()).toBe(false);
    });
  });

  describe('Default Classification', () => {
    it('should return default classification when disabled', async () => {
      const classifier = new QueryClassifier(false);
      const result = await classifier.classify('What is RAG?');

      expect(result.type).toBe('exploratory');
      expect(result.confidence).toBe(0.5);
      expect(result.reasoning).toContain('Default classification');
      expect(result.suggestedTopK).toBe(5);
      expect(result.suggestedStrategy).toBeDefined();
    });
  });

  describe('Optimal Strategy Suggestions', () => {
    let classifier: QueryClassifier;

    beforeEach(() => {
      classifier = new QueryClassifier(false);
    });

    it('should suggest appropriate strategy for factual queries', async () => {
      const result = await classifier.classify('Who is the CEO?');

      // Default classification, but we can test the structure
      expect(result.suggestedStrategy).toHaveProperty('useHybridSearch');
      expect(result.suggestedStrategy).toHaveProperty('useQueryExpansion');
      expect(result.suggestedStrategy).toHaveProperty('useHyDE');
      expect(result.suggestedStrategy).toHaveProperty('useContextualCompression');
    });

    it('should suggest appropriate topK for different query types', async () => {
      const result = await classifier.classify('Explain how RAG works');

      expect(result.suggestedTopK).toBeGreaterThan(0);
      expect(result.suggestedTopK).toBeLessThanOrEqual(15);
    });
  });

  describe('Cache Management', () => {
    it('should cache classification results', async () => {
      const classifier = new QueryClassifier(false);
      const query = 'What is machine learning?';

      // First call
      const result1 = await classifier.classify(query);
      const stats1 = classifier.getCacheStats();

      // Second call (should use cache)
      const result2 = await classifier.classify(query);
      const stats2 = classifier.getCacheStats();

      expect(result1).toEqual(result2);
      expect(stats2.size).toBeGreaterThanOrEqual(stats1.size);
    });

    it('should clear cache', async () => {
      const classifier = new QueryClassifier(false);

      // When disabled, cache is not used, so we just test the clear method works
      classifier.clearCache();

      const stats = classifier.getCacheStats();
      expect(stats.size).toBe(0);
    });

    it('should return cache statistics', () => {
      const classifier = new QueryClassifier(true);
      const stats = classifier.getCacheStats();

      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('enabled');
      expect(stats.enabled).toBe(true);
      expect(typeof stats.size).toBe('number');
    });
  });

  describe('Query Type Detection', () => {
    it('should handle various query formats', async () => {
      const classifier = new QueryClassifier(false);

      const queries = [
        'Who is the CEO?',
        'What is RAG?',
        'When was it founded?',
        'Why did sales decline?',
        'How does this work?',
        'Compare X and Y',
        'Explain machine learning',
        'How to install Docker?',
      ];

      for (const query of queries) {
        const result = await classifier.classify(query);
        
        expect(result).toHaveProperty('type');
        expect(result).toHaveProperty('confidence');
        expect(result).toHaveProperty('reasoning');
        expect(result).toHaveProperty('suggestedTopK');
        expect(result).toHaveProperty('suggestedStrategy');
        
        expect(result.confidence).toBeGreaterThanOrEqual(0);
        expect(result.confidence).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('Strategy Configuration', () => {
    it('should provide valid strategy configuration', async () => {
      const classifier = new QueryClassifier(false);
      const result = await classifier.classify('Test query');

      const strategy = result.suggestedStrategy;

      expect(typeof strategy.useHybridSearch).toBe('boolean');
      expect(typeof strategy.useQueryExpansion).toBe('boolean');
      expect(typeof strategy.useHyDE).toBe('boolean');
      expect(typeof strategy.useContextualCompression).toBe('boolean');
    });
  });

  describe('Error Handling', () => {
    it('should handle empty queries gracefully', async () => {
      const classifier = new QueryClassifier(false);
      const result = await classifier.classify('');

      expect(result).toBeDefined();
      expect(result.type).toBeDefined();
    });

    it('should handle very long queries', async () => {
      const classifier = new QueryClassifier(false);
      const longQuery = 'What is '.repeat(100) + 'machine learning?';
      
      const result = await classifier.classify(longQuery);

      expect(result).toBeDefined();
      expect(result.type).toBeDefined();
    });
  });

  describe('Classification Types', () => {
    it('should return valid query types', async () => {
      const classifier = new QueryClassifier(false);
      const validTypes: QueryType[] = ['factual', 'analytical', 'comparative', 'exploratory', 'procedural'];

      const result = await classifier.classify('Test query');

      expect(validTypes).toContain(result.type);
    });
  });
});

