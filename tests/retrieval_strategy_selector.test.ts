/**
 * Tests for Retrieval Strategy Selector
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { RetrievalStrategySelector } from '../src/retrieve/retrieval_strategy_selector.js';
import type { QueryComplexity } from '../src/retrieve/query_complexity_analyzer.js';

describe('RetrievalStrategySelector', () => {
  let selector: RetrievalStrategySelector;

  beforeEach(() => {
    selector = new RetrievalStrategySelector();
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const selector = new RetrievalStrategySelector();
      expect(selector).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const selector = new RetrievalStrategySelector({
        minTopK: 5,
        maxTopK: 20,
        enableMultiQuery: false,
      });
      expect(selector).toBeDefined();
    });
  });

  describe('Simple Query Strategy', () => {
    it('should select basic strategy for simple queries', async () => {
      const complexity: QueryComplexity = {
        score: 0.15,
        category: 'simple',
        factors: {
          wordCount: 3,
          hasComparison: false,
          hasMultipleEntities: false,
          requiresReasoning: false,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 1,
        },
        reasoning: 'Simple query',
      };

      const strategy = await selector.selectStrategy(complexity);

      expect(strategy.topK).toBeGreaterThanOrEqual(3);
      expect(strategy.topK).toBeLessThanOrEqual(5);
      expect(strategy.useMultiQuery).toBe(false);
      expect(strategy.useRecursiveRetrieval).toBe(false);
      expect(strategy.useQueryExpansion).toBe(false);
      expect(strategy.useHyDE).toBe(false);
      expect(strategy.diversityWeight).toBe(0.3);
      expect(strategy.reasoning).toContain('Simple query');
    });
  });

  describe('Moderate Query Strategy', () => {
    it('should select standard strategy for moderate queries', async () => {
      const complexity: QueryComplexity = {
        score: 0.4,
        category: 'moderate',
        factors: {
          wordCount: 8,
          hasComparison: false,
          hasMultipleEntities: false,
          requiresReasoning: false,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 1,
        },
        reasoning: 'Moderate query',
      };

      const strategy = await selector.selectStrategy(complexity);

      expect(strategy.topK).toBeGreaterThanOrEqual(5);
      expect(strategy.topK).toBeLessThanOrEqual(8);
      expect(strategy.useMultiQuery).toBe(false);
      expect(strategy.useRecursiveRetrieval).toBe(false);
      expect(strategy.diversityWeight).toBe(0.5);
      expect(strategy.reasoning).toContain('Moderate query');
    });

    it('should enable query expansion for reasoning queries', async () => {
      const complexity: QueryComplexity = {
        score: 0.4,
        category: 'moderate',
        factors: {
          wordCount: 8,
          hasComparison: false,
          hasMultipleEntities: false,
          requiresReasoning: true,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 1,
        },
        reasoning: 'Moderate query with reasoning',
      };

      const strategy = await selector.selectStrategy(complexity);

      expect(strategy.useQueryExpansion).toBe(true);
      expect(strategy.reasoning).toContain('query expansion');
    });
  });

  describe('Complex Query Strategy', () => {
    it('should select advanced strategy for complex queries', async () => {
      const complexity: QueryComplexity = {
        score: 0.65,
        category: 'complex',
        factors: {
          wordCount: 15,
          hasComparison: true,
          hasMultipleEntities: true,
          requiresReasoning: true,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 2,
        },
        reasoning: 'Complex query',
      };

      const strategy = await selector.selectStrategy(complexity);

      expect(strategy.topK).toBeGreaterThanOrEqual(8);
      expect(strategy.topK).toBeLessThanOrEqual(12);
      expect(strategy.useMultiQuery).toBe(true);
      expect(strategy.useRecursiveRetrieval).toBe(true);
      expect(strategy.useQueryExpansion).toBe(true);
      expect(strategy.diversityWeight).toBe(0.7);
      expect(strategy.reasoning).toContain('Complex query');
    });
  });

  describe('Very Complex Query Strategy', () => {
    it('should select maximum strategy for very complex queries', async () => {
      const complexity: QueryComplexity = {
        score: 0.85,
        category: 'very_complex',
        factors: {
          wordCount: 35,
          hasComparison: true,
          hasMultipleEntities: true,
          requiresReasoning: true,
          hasTemporalAspect: true,
          hasNegation: true,
          hasConditional: true,
          questionDepth: 3,
        },
        reasoning: 'Very complex query',
      };

      const strategy = await selector.selectStrategy(complexity);

      expect(strategy.topK).toBeGreaterThanOrEqual(12);
      expect(strategy.topK).toBeLessThanOrEqual(15);
      expect(strategy.useMultiQuery).toBe(true);
      expect(strategy.useRecursiveRetrieval).toBe(true);
      expect(strategy.useQueryExpansion).toBe(true);
      expect(strategy.useHyDE).toBe(true);
      expect(strategy.diversityWeight).toBe(0.8);
      expect(strategy.reasoning).toContain('Very complex query');
    });
  });

  describe('Custom Options', () => {
    it('should respect custom topK limits', async () => {
      const customSelector = new RetrievalStrategySelector({
        minTopK: 10,
        maxTopK: 20,
      });

      const simpleComplexity: QueryComplexity = {
        score: 0.15,
        category: 'simple',
        factors: {
          wordCount: 3,
          hasComparison: false,
          hasMultipleEntities: false,
          requiresReasoning: false,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 1,
        },
        reasoning: 'Simple query',
      };

      const strategy = await customSelector.selectStrategy(simpleComplexity);
      expect(strategy.topK).toBeGreaterThanOrEqual(10);
    });

    it('should disable features when configured', async () => {
      const customSelector = new RetrievalStrategySelector({
        enableMultiQuery: false,
        enableRecursiveRetrieval: false,
        enableQueryExpansion: false,
        enableHyDE: false,
      });

      const complexComplexity: QueryComplexity = {
        score: 0.65,
        category: 'complex',
        factors: {
          wordCount: 15,
          hasComparison: true,
          hasMultipleEntities: true,
          requiresReasoning: true,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 2,
        },
        reasoning: 'Complex query',
      };

      const strategy = await customSelector.selectStrategy(complexComplexity);
      expect(strategy.useMultiQuery).toBe(false);
      expect(strategy.useRecursiveRetrieval).toBe(false);
      expect(strategy.useQueryExpansion).toBe(false);
      expect(strategy.useHyDE).toBe(false);
    });
  });

  describe('Strategy Reasoning', () => {
    it('should include score in reasoning', async () => {
      const complexity: QueryComplexity = {
        score: 0.42,
        category: 'moderate',
        factors: {
          wordCount: 8,
          hasComparison: false,
          hasMultipleEntities: false,
          requiresReasoning: false,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 1,
        },
        reasoning: 'Moderate query',
      };

      const strategy = await selector.selectStrategy(complexity);
      expect(strategy.reasoning).toMatch(/score.*0\.42/);
    });

    it('should include topK in reasoning', async () => {
      const complexity: QueryComplexity = {
        score: 0.65,
        category: 'complex',
        factors: {
          wordCount: 15,
          hasComparison: true,
          hasMultipleEntities: true,
          requiresReasoning: true,
          hasTemporalAspect: false,
          hasNegation: false,
          hasConditional: false,
          questionDepth: 2,
        },
        reasoning: 'Complex query',
      };

      const strategy = await selector.selectStrategy(complexity);
      expect(strategy.reasoning).toMatch(/topK=\d+/);
    });
  });
});
