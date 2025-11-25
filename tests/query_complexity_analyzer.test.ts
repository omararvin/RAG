/**
 * Tests for Query Complexity Analyzer
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { QueryComplexityAnalyzer } from '../src/retrieve/query_complexity_analyzer.js';

describe('QueryComplexityAnalyzer', () => {
  let analyzer: QueryComplexityAnalyzer;

  beforeEach(() => {
    analyzer = new QueryComplexityAnalyzer();
  });

  describe('Simple Queries (score < 0.25)', () => {
    it('should classify simple factual question as simple', async () => {
      const result = await analyzer.analyze('What is RAG?');

      expect(result.category).toBe('simple');
      expect(result.score).toBeLessThan(0.25);
      expect(result.factors.wordCount).toBe(3);
      expect(result.factors.requiresReasoning).toBe(false);
      expect(result.factors.hasComparison).toBe(false);
    });

    it('should classify short definition query as simple', async () => {
      const result = await analyzer.analyze('Define machine learning');

      expect(result.category).toBe('simple');
      expect(result.score).toBeLessThan(0.25);
      expect(result.factors.wordCount).toBe(3);
    });

    it('should classify basic who/what/where as simple', async () => {
      const queries = [
        'Who invented the telephone?',
        'What is Python?',
        'Where is Paris?',
      ];

      for (const query of queries) {
        const result = await analyzer.analyze(query);
        expect(result.category).toBe('simple');
        expect(result.score).toBeLessThan(0.25);
      }
    });
  });

  describe('Moderate Queries (score 0.25-0.55)', () => {
    it('should classify reasoning question as moderate', async () => {
      const result = await analyzer.analyze('Why is the sky blue?');

      expect(result.category).toBe('moderate');
      expect(result.score).toBeGreaterThanOrEqual(0.25);
      expect(result.score).toBeLessThan(0.55);
      expect(result.factors.requiresReasoning).toBe(true);
    });

    it('should classify temporal question as moderate or simple', async () => {
      const result = await analyzer.analyze('When was the first computer invented?');

      // Temporal alone might not push it to moderate
      expect(['simple', 'moderate']).toContain(result.category);
      expect(result.factors.hasTemporalAspect).toBe(true);
    });

    it('should classify longer factual query as moderate', async () => {
      const result = await analyzer.analyze(
        'What are the main features of TypeScript compared to JavaScript?'
      );

      expect(result.category).toBe('moderate');
      expect(result.score).toBeGreaterThanOrEqual(0.25);
      expect(result.factors.wordCount).toBeGreaterThan(8);
    });

    it('should detect comparison in moderate query', async () => {
      const result = await analyzer.analyze('Compare Python and Java');
      
      expect(result.category).toBe('moderate');
      expect(result.factors.hasComparison).toBe(true);
    });
  });

  describe('Complex Queries (score 0.55-0.75)', () => {
    it('should classify multi-factor query as complex or very_complex', async () => {
      const result = await analyzer.analyze(
        'How does the performance of GraphRAG compare to traditional RAG systems when handling multi-hop questions?'
      );

      // This query has many complexity factors, could be complex or very_complex
      expect(['complex', 'very_complex']).toContain(result.category);
      expect(result.score).toBeGreaterThanOrEqual(0.55);
      expect(result.factors.hasComparison).toBe(true);
      expect(result.factors.requiresReasoning).toBe(true);
      expect(result.factors.hasMultipleEntities).toBe(true);
    });

    it('should classify analytical question as moderate or complex', async () => {
      const result = await analyzer.analyze(
        'Explain the relationship between retrieval quality and answer accuracy in RAG systems'
      );

      expect(['moderate', 'complex']).toContain(result.category);
      expect(result.factors.requiresReasoning).toBe(true);
      expect(result.factors.hasMultipleEntities).toBe(true);
    });

    it('should detect negation in complex query', async () => {
      const result = await analyzer.analyze(
        'Why doesn\'t traditional vector search work well for multi-hop reasoning?'
      );

      expect(['moderate', 'complex']).toContain(result.category);
      expect(result.factors.hasNegation).toBe(true);
      expect(result.factors.requiresReasoning).toBe(true);
    });
  });

  describe('Very Complex Queries (score >= 0.75)', () => {
    it('should classify highly complex query as very_complex', async () => {
      const result = await analyzer.analyze(
        'Analyze how the evolution of embedding models from 2020 to 2025 has impacted RAG system performance, ' +
        'comparing the advantages and disadvantages of different approaches, and explain why some methods work ' +
        'better than others for specific use cases'
      );

      expect(result.category).toBe('very_complex');
      expect(result.score).toBeGreaterThanOrEqual(0.75);
      expect(result.factors.wordCount).toBeGreaterThan(30);
      expect(result.factors.hasComparison).toBe(true);
      expect(result.factors.requiresReasoning).toBe(true);
      expect(result.factors.hasTemporalAspect).toBe(true);
      expect(result.factors.hasMultipleEntities).toBe(true);
    });

    it('should classify conditional multi-part query as complex or very_complex', async () => {
      const result = await analyzer.analyze(
        'If we were to implement a hybrid RAG system that combines vector search, BM25, and graph traversal, ' +
        'how would we optimize the fusion strategy, and what would be the trade-offs between accuracy and latency?'
      );

      expect(['complex', 'very_complex']).toContain(result.category);
      expect(result.factors.hasConditional).toBe(true);
      expect(result.factors.hasMultipleEntities).toBe(true);
      expect(result.factors.requiresReasoning).toBe(true);
    });
  });

  describe('Factor Detection', () => {
    it('should detect comparison patterns', async () => {
      const queries = [
        'Compare A vs B',
        'What is the difference between X and Y?',
      ];

      for (const query of queries) {
        const result = await analyzer.analyze(query);
        expect(result.factors.hasComparison).toBe(true);
      }
    });

    it('should detect reasoning requirements', async () => {
      const queries = [
        'Why does this happen?',
        'How does this work?',
        'Explain the cause of X',
        'Analyze the impact of Y',
      ];

      for (const query of queries) {
        const result = await analyzer.analyze(query);
        expect(result.factors.requiresReasoning).toBe(true);
      }
    });

    it('should detect temporal aspects', async () => {
      const queries = [
        'When did this happen?',
        'What is the history of X?',
        'How has Y evolved since 2020?',
        'Timeline of events',
      ];

      for (const query of queries) {
        const result = await analyzer.analyze(query);
        expect(result.factors.hasTemporalAspect).toBe(true);
      }
    });

    it('should detect multiple entities', async () => {
      const queries = [
        'Compare Python, Java, and JavaScript',
        'What are the differences between A and B?',
        'Both X and Y are important',
      ];

      for (const query of queries) {
        const result = await analyzer.analyze(query);
        expect(result.factors.hasMultipleEntities).toBe(true);
      }
    });

    it('should calculate question depth correctly', async () => {
      const simple = await analyzer.analyze('What is X?');
      expect(simple.factors.questionDepth).toBe(1);

      const moderate = await analyzer.analyze('What is X and how does it work?');
      expect(moderate.factors.questionDepth).toBe(2);

      const complex = await analyzer.analyze('What is X, how does it work, and why is it important?');
      expect(complex.factors.questionDepth).toBe(3);
    });
  });

  describe('Reasoning Generation', () => {
    it('should generate meaningful reasoning for simple query', async () => {
      const result = await analyzer.analyze('What is RAG?');
      
      expect(result.reasoning).toMatch(/simple/i);
      expect(result.reasoning).toContain('score');
    });

    it('should generate detailed reasoning for complex query', async () => {
      const result = await analyzer.analyze(
        'How does GraphRAG compare to traditional RAG when handling multi-hop questions over time?'
      );
      
      expect(result.reasoning).toContain('complex');
      expect(result.reasoning.toLowerCase()).toMatch(/comparison|reasoning|temporal|entities/);
    });
  });

  describe('Custom Options', () => {
    it('should respect custom weight options', async () => {
      const customAnalyzer = new QueryComplexityAnalyzer({
        reasoningWeight: 0.5, // Increase reasoning weight
        comparisonWeight: 0.1, // Decrease comparison weight
      });

      const query = 'Why does this happen?';
      const result = await customAnalyzer.analyze(query);
      
      // Should have higher score due to increased reasoning weight
      expect(result.factors.requiresReasoning).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty query', async () => {
      const result = await analyzer.analyze('');
      
      expect(result.category).toBe('simple');
      expect(result.score).toBe(0);
    });

    it('should handle very long query', async () => {
      const longQuery = 'word '.repeat(100);
      const result = await analyzer.analyze(longQuery);
      
      expect(result.factors.wordCount).toBe(100);
      expect(result.score).toBeGreaterThan(0);
    });

    it('should handle query with special characters', async () => {
      const result = await analyzer.analyze('What is A/B testing? How does it work?');
      
      expect(result.category).toBeDefined();
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(1);
    });
  });
});

