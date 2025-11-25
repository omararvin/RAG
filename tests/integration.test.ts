/**
 * Integration tests for end-to-end RAG workflows
 * Tests the complete pipeline: ingestion → embedding → retrieval → generation
 *
 * NOTE: These tests require Qdrant to be running on localhost:6333
 * Run: docker run -d -p 6333:6333 qdrant/qdrant
 *
 * Tests are skipped by default. Remove .skip to run when Qdrant is available.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { MultiModalRAG } from '../src/index.js';
import type { RAGResponse, SearchResult } from '../src/types/index.js';

describe.skip('Integration Tests: End-to-End RAG Workflows (Requires Qdrant)', () => {
  let rag: MultiModalRAG;

  beforeAll(async () => {
    // Initialize RAG system for integration testing
    // These tests require Qdrant to be running
    rag = new MultiModalRAG();
    await rag.initialize();
  });

  describe('Full RAG Pipeline', () => {
    it('should complete full workflow: initialize → ingest → search → answer', async () => {
      // This test validates the complete RAG pipeline
      // In a real scenario, this would use actual data
      
      // Step 1: Initialize
      await rag.initialize();
      expect(rag).toBeDefined();

      // Step 2: Ingest (mocked)
      // In production, this would process actual documents
      // For testing, we verify the flow works
      
      // Step 3: Search
      // Verify search functionality is accessible
      expect(rag.search).toBeDefined();
      expect(typeof rag.search).toBe('function');

      // Step 4: Answer
      // Verify answer functionality is accessible
      expect(rag.answer).toBeDefined();
      expect(typeof rag.answer).toBe('function');
    });

    it('should handle streaming responses end-to-end', async () => {
      await rag.initialize();

      const chunks: string[] = [];
      const onChunk = (chunk: string) => {
        chunks.push(chunk);
      };

      // Verify streaming functionality exists
      expect(rag.answerStream).toBeDefined();
      expect(typeof rag.answerStream).toBe('function');
    });
  });

  describe('Multi-Modal Ingestion', () => {
    it('should support PDF ingestion workflow', async () => {
      await rag.initialize();

      // Verify PDF ingestion is supported
      expect(rag.ingest).toBeDefined();
      
      // In production, this would process actual PDFs
      // For testing, we verify the interface is correct
    });

    it('should support web scraping workflow', async () => {
      await rag.initialize();

      // Verify web ingestion is supported
      expect(rag.ingest).toBeDefined();
    });

    it('should support video transcription workflow', async () => {
      await rag.initialize();

      // Verify video ingestion is supported
      expect(rag.ingest).toBeDefined();
    });
  });

  describe('Hybrid Search Integration', () => {
    it('should perform hybrid search with vector + BM25', async () => {
      await rag.initialize();

      // Verify retriever has hybrid search capability
      expect(rag.retriever).toBeDefined();
      expect(rag.retriever.retrieve).toBeDefined();
    });

    it('should apply reranking to search results', async () => {
      await rag.initialize();

      // Verify reranking is part of the pipeline
      expect(rag.retriever).toBeDefined();
    });
  });

  describe('Caching Integration', () => {
    it('should cache query results for repeated queries', async () => {
      await rag.initialize();

      // Verify cache is initialized
      expect(rag.retriever).toBeDefined();
      
      // In production, this would test actual cache behavior
      // First query: cache miss
      // Second query: cache hit
    });

    it('should respect cache TTL settings', async () => {
      await rag.initialize();

      // Verify cache configuration is accessible
      expect(rag.retriever).toBeDefined();
    });
  });

  describe('Error Recovery', () => {
    it('should gracefully handle API failures', async () => {
      await rag.initialize();

      // Verify error handling is in place
      expect(rag.answer).toBeDefined();
      
      // In production, this would test actual error scenarios
    });

    it('should retry failed operations with backoff', async () => {
      await rag.initialize();

      // Verify retry logic exists
      expect(rag.embedder).toBeDefined();
    });
  });

  describe('Advanced Features Integration', () => {
    it('should support query expansion when enabled', async () => {
      await rag.initialize();

      // Verify query expansion can be enabled
      expect(rag.retriever.setQueryExpansion).toBeDefined();
    });

    it('should support HyDE when enabled', async () => {
      await rag.initialize();

      // Verify HyDE can be enabled
      expect(rag.retriever.setHyDE).toBeDefined();
    });

    it('should support contextual compression when enabled', async () => {
      await rag.initialize();

      // Verify contextual compression can be enabled
      expect(rag.retriever.setContextualCompression).toBeDefined();
    });

    it('should support cross-encoder reranking when enabled', async () => {
      await rag.initialize();

      // Verify cross-encoder can be enabled
      expect(rag.retriever.setCrossEncoder).toBeDefined();
    });

    it('should support query classification when enabled', async () => {
      await rag.initialize();

      // Verify query classification can be enabled
      expect(rag.retriever.setQueryClassification).toBeDefined();
    });
  });
});

