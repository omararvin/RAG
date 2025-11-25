/**
 * Tests for Retrieval Evaluator (CRAG component)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RetrievalEvaluator } from '../src/retrieve/retrieval_evaluator.js';
import type { SearchResult } from '../src/types/index.js';

// Create a mock create function
const mockCreate = vi.fn();

// Mock Anthropic
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: {
        create: mockCreate,
      },
    })),
  };
});

describe('RetrievalEvaluator', () => {
  let evaluator: RetrievalEvaluator;

  beforeEach(() => {
    // Reset mock before each test
    mockCreate.mockReset();

    evaluator = new RetrievalEvaluator({
      qualityThreshold: 0.7,
      ambiguousRange: [0.4, 0.7],
    });
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const defaultEvaluator = new RetrievalEvaluator();
      expect(defaultEvaluator).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const customEvaluator = new RetrievalEvaluator({
        qualityThreshold: 0.8,
        ambiguousRange: [0.5, 0.8],
      });
      expect(customEvaluator).toBeDefined();
    });
  });

  describe('evaluateRetrieval()', () => {
    it('should return incorrect quality for empty documents', async () => {
      const result = await evaluator.evaluateRetrieval('test query', []);

      expect(result.quality).toBe('incorrect');
      expect(result.confidence).toBe(1.0);
      expect(result.needsWebSearch).toBe(true);
      expect(result.documentScores).toHaveLength(0);
    });

    it('should return correct quality for high-scoring documents', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.9,
              hasKeyEntities: true,
              coverageScore: 0.85,
              reasoning: 'Highly relevant document',
            }),
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Relevant content about the query',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.9,
        },
      ];

      const result = await evaluator.evaluateRetrieval('test query', documents);

      expect(result.quality).toBe('correct');
      expect(result.confidence).toBeGreaterThanOrEqual(0.7);
      expect(result.needsWebSearch).toBe(false);
      expect(result.documentScores).toHaveLength(1);
    });

    it('should return incorrect quality for low-scoring documents', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.2,
              hasKeyEntities: false,
              coverageScore: 0.1,
              reasoning: 'Not relevant',
            }),
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Irrelevant content',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.2,
        },
      ];

      const result = await evaluator.evaluateRetrieval('test query', documents);

      expect(result.quality).toBe('incorrect');
      expect(result.needsWebSearch).toBe(true);
    });

    it('should return ambiguous quality for medium-scoring documents', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.55,
              hasKeyEntities: true,
              coverageScore: 0.5,
              reasoning: 'Partially relevant',
            }),
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Somewhat relevant content',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.55,
        },
      ];

      const result = await evaluator.evaluateRetrieval('test query', documents);

      expect(result.quality).toBe('ambiguous');
      expect(result.confidence).toBe(0.5);
    });
  });

  describe('scoreDocuments()', () => {
    it('should score multiple documents', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 0.8,
              hasKeyEntities: true,
              coverageScore: 0.75,
              reasoning: 'Good document',
            }),
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Content 1',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.8,
        },
        {
          chunk: {
            id: 'doc2',
            text: 'Content 2',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.7,
        },
      ];

      const scores = await evaluator.scoreDocuments('test query', documents);

      expect(scores).toHaveLength(2);
      expect(scores[0].documentId).toBe('doc1');
      expect(scores[1].documentId).toBe('doc2');
    });

    it('should handle scoring errors gracefully', async () => {
      mockCreate.mockRejectedValue(new Error('API Error'));

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Content',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.5,
        },
      ];

      const scores = await evaluator.scoreDocuments('test query', documents);

      expect(scores).toHaveLength(1);
      expect(scores[0].relevanceScore).toBe(0.0);
      expect(scores[0].reasoning).toBe('Error during scoring');
    });
  });

  describe('needsWebSearch()', () => {
    it('should return true for incorrect quality', () => {
      const evaluation = {
        quality: 'incorrect' as const,
        confidence: 0.8,
        reasoning: 'Low quality',
        documentScores: [],
        needsWebSearch: true,
      };

      expect(evaluator.needsWebSearch(evaluation)).toBe(true);
    });

    it('should return false for correct quality', () => {
      const evaluation = {
        quality: 'correct' as const,
        confidence: 0.9,
        reasoning: 'High quality',
        documentScores: [],
        needsWebSearch: false,
      };

      expect(evaluator.needsWebSearch(evaluation)).toBe(false);
    });
  });

  describe('Edge Cases', () => {
    it('should handle malformed JSON responses', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'Not valid JSON',
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Content',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.5,
        },
      ];

      const result = await evaluator.evaluateRetrieval('test query', documents);

      expect(result.documentScores).toHaveLength(1);
      expect(result.documentScores[0].relevanceScore).toBe(0.5);
    });

    it('should clamp scores to [0, 1] range', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              relevanceScore: 1.5, // Out of range
              hasKeyEntities: true,
              coverageScore: -0.2, // Out of range
              reasoning: 'Test',
            }),
          },
        ],
      });

      const documents: SearchResult[] = [
        {
          chunk: {
            id: 'doc1',
            text: 'Content',
            metadata: { sourceType: 'pdf' },
          },
          score: 0.5,
        },
      ];

      const scores = await evaluator.scoreDocuments('test query', documents);

      expect(scores[0].relevanceScore).toBeLessThanOrEqual(1);
      expect(scores[0].relevanceScore).toBeGreaterThanOrEqual(0);
      expect(scores[0].coverageScore).toBeLessThanOrEqual(1);
      expect(scores[0].coverageScore).toBeGreaterThanOrEqual(0);
    });
  });
});

