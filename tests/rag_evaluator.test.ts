/**
 * Unit tests for RAG Evaluator
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RAGEvaluator } from '../src/evaluation/rag_evaluator.js';
import type { SearchResult } from '../src/types/index.js';
import { EvaluationError } from '../src/utils/errors.js';

// Create mock function
const mockCreate = vi.fn();

// Mock Anthropic SDK
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: {
        create: mockCreate,
      },
    })),
  };
});

describe('RAGEvaluator', () => {
  let evaluator: RAGEvaluator;

  const sampleSearchResults: SearchResult[] = [
    {
      chunk: {
        id: '1',
        text: 'RAG stands for Retrieval-Augmented Generation. It combines retrieval and generation.',
        metadata: {
          sourceId: 'doc1.pdf',
          sourceType: 'pdf',
          chunkIndex: 0,
          createdAt: new Date(),
        },
      },
      score: 0.95,
    },
    {
      chunk: {
        id: '2',
        text: 'RAG systems use vector databases to store and retrieve relevant information.',
        metadata: {
          sourceId: 'doc1.pdf',
          sourceType: 'pdf',
          chunkIndex: 1,
          createdAt: new Date(),
        },
      },
      score: 0.88,
    },
  ];

  beforeEach(() => {
    mockCreate.mockReset();
    evaluator = new RAGEvaluator();
  });

  describe('Initialization', () => {
    it('should initialize with default configuration', () => {
      expect(evaluator).toBeDefined();
    });

    it('should initialize with custom configuration', () => {
      const customEvaluator = new RAGEvaluator({
        weights: {
          contextRelevance: 0.4,
          answerFaithfulness: 0.3,
          answerRelevance: 0.2,
          noiseRobustness: 0.1,
        },
        llm: {
          model: 'claude-3-5-sonnet-20241022',
          maxTokens: 1000,
          temperature: 0.1,
        },
      });

      expect(customEvaluator).toBeDefined();
    });
  });

  describe('evaluate()', () => {
    it('should evaluate a RAG response with all metrics', async () => {
      // Mock context relevance response
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: '[2, 2]' }],
      });

      // Mock answer faithfulness response
      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              claims: ['RAG combines retrieval and generation', 'RAG uses vector databases'],
              supported: [true, true],
            }),
          },
        ],
      });

      // Mock answer relevance response
      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.9,
              keyTerms: ['RAG', 'retrieval', 'generation'],
              termsCovered: ['RAG', 'retrieval', 'generation'],
            }),
          },
        ],
      });

      const result = await evaluator.evaluate(
        'What is RAG?',
        'RAG stands for Retrieval-Augmented Generation. It combines retrieval and generation using vector databases.',
        sampleSearchResults
      );

      expect(result).toBeDefined();
      expect(result.contextRelevance).toBeGreaterThan(0);
      expect(result.answerFaithfulness).toBeGreaterThan(0);
      expect(result.answerRelevance).toBeGreaterThan(0);
      expect(result.noiseRobustness).toBeGreaterThan(0);
      expect(result.overallScore).toBeGreaterThan(0);
      expect(result.breakdown).toBeDefined();
      expect(result.evaluatedAt).toBeInstanceOf(Date);
      expect(result.evaluationTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty retrieved chunks', async () => {
      // Mock answer faithfulness response (still needed even with empty chunks)
      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              claims: ['RAG stands for Retrieval-Augmented Generation'],
              supported: [false], // No chunks to support it
            }),
          },
        ],
      });

      // Mock answer relevance response
      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.8,
              keyTerms: ['RAG'],
              termsCovered: ['RAG'],
            }),
          },
        ],
      });

      const result = await evaluator.evaluate(
        'What is RAG?',
        'RAG stands for Retrieval-Augmented Generation.',
        []
      );

      expect(result.contextRelevance).toBe(0);
      expect(result.breakdown.totalChunks).toBe(0);
    });

    it('should throw EvaluationError on API failure', async () => {
      mockCreate.mockRejectedValue(new Error('API Error'));

      await expect(
        evaluator.evaluate('What is RAG?', 'RAG is...', sampleSearchResults)
      ).rejects.toThrow(EvaluationError);
    });

    it('should include error context in EvaluationError', async () => {
      mockCreate.mockRejectedValue(new Error('API Error'));

      try {
        await evaluator.evaluate('What is RAG?', 'RAG is...', sampleSearchResults);
      } catch (error) {
        expect(error).toBeInstanceOf(EvaluationError);
        const evalError = error as EvaluationError;
        expect(evalError.context).toBeDefined();
        expect(evalError.context?.question).toBe('What is RAG?');
        expect(evalError.context?.chunksCount).toBe(2);
      }
    });
  });

  describe('Metric Calculations', () => {
    it('should calculate weighted overall score correctly', async () => {
      // Mock all responses
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: '[2, 2]' }],
      });

      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              claims: ['claim1', 'claim2'],
              supported: [true, true],
            }),
          },
        ],
      });

      mockCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.8,
              keyTerms: ['term1', 'term2'],
              termsCovered: ['term1', 'term2'],
            }),
          },
        ],
      });

      const result = await evaluator.evaluate(
        'Test question',
        'Test answer',
        sampleSearchResults
      );

      // Default weights: contextRelevance=0.3, answerFaithfulness=0.4, answerRelevance=0.2, noiseRobustness=0.1
      const expectedScore =
        result.contextRelevance * 0.3 +
        result.answerFaithfulness * 0.4 +
        result.answerRelevance * 0.2 +
        result.noiseRobustness * 0.1;

      expect(result.overallScore).toBeCloseTo(expectedScore, 2);
    });
  });
});


