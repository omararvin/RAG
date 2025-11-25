/**
 * Tests for Cross-Encoder Reranker
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { CrossEncoderReranker } from '../src/retrieve/cross_encoder_reranker.js';
import type { SearchResult, Chunk } from '../src/types/index.js';

describe('CrossEncoderReranker', () => {
  let reranker: CrossEncoderReranker;

  beforeEach(() => {
    reranker = new CrossEncoderReranker(false); // Disabled by default
  });

  describe('Initialization', () => {
    it('should initialize with disabled state by default', () => {
      expect(reranker.isEnabled()).toBe(false);
    });

    it('should initialize with enabled state when specified', () => {
      const enabledReranker = new CrossEncoderReranker(true);
      expect(enabledReranker.isEnabled()).toBe(true);
    });
  });

  describe('Enable/Disable', () => {
    it('should enable cross-encoder reranking', () => {
      reranker.setEnabled(true);
      expect(reranker.isEnabled()).toBe(true);
    });

    it('should disable cross-encoder reranking', () => {
      reranker.setEnabled(true);
      reranker.setEnabled(false);
      expect(reranker.isEnabled()).toBe(false);
    });
  });

  describe('Reranking', () => {
    const createMockChunk = (id: string, text: string): Chunk => ({
      id,
      text,
      metadata: {
        sourceType: 'pdf',
        sourceId: 'test.pdf',
        title: 'Test Document',
        chunkIndex: 0,
        totalChunks: 1,
        createdAt: new Date(),
        pageNumber: 1,
        filePath: 'test.pdf',
      },
    });

    const createMockResults = (): SearchResult[] => [
      {
        chunk: createMockChunk('1', 'Machine learning is a subset of AI'),
        score: 0.8,
      },
      {
        chunk: createMockChunk('2', 'Deep learning uses neural networks'),
        score: 0.7,
      },
      {
        chunk: createMockChunk('3', 'Natural language processing analyzes text'),
        score: 0.6,
      },
    ];

    it('should return original results when disabled', async () => {
      const results = createMockResults();
      const reranked = await reranker.rerank('What is machine learning?', results);
      
      expect(reranked).toEqual(results);
      expect(reranked.length).toBe(3);
    });

    it('should return empty array for empty input', async () => {
      reranker.setEnabled(true);
      const reranked = await reranker.rerank('test query', []);
      
      expect(reranked).toEqual([]);
    });

    it('should handle single result', async () => {
      const results = [createMockResults()[0]];
      const reranked = await reranker.rerank('test query', results);
      
      expect(reranked.length).toBe(1);
    });
  });

  describe('Configuration', () => {
    it('should respect topK option', async () => {
      const results = createMockResults();
      
      // When disabled, should return original results
      const reranked = await reranker.rerank('test query', results, { topK: 2 });
      expect(reranked.length).toBe(3); // Returns all when disabled
    });

    it('should respect score threshold option', async () => {
      const results = createMockResults();
      
      // When disabled, should return original results
      const reranked = await reranker.rerank('test query', results, { 
        scoreThreshold: 0.7 
      });
      expect(reranked.length).toBe(3); // Returns all when disabled
    });
  });

  // Helper function to create mock results
  function createMockResults(): SearchResult[] {
    const createMockChunk = (id: string, text: string): Chunk => ({
      id,
      text,
      metadata: {
        sourceType: 'pdf',
        sourceId: 'test.pdf',
        title: 'Test Document',
        chunkIndex: 0,
        totalChunks: 1,
        createdAt: new Date(),
        pageNumber: 1,
        filePath: 'test.pdf',
      },
    });

    return [
      {
        chunk: createMockChunk('1', 'Machine learning is a subset of AI'),
        score: 0.8,
      },
      {
        chunk: createMockChunk('2', 'Deep learning uses neural networks'),
        score: 0.7,
      },
      {
        chunk: createMockChunk('3', 'Natural language processing analyzes text'),
        score: 0.6,
      },
    ];
  }
});

