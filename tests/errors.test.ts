/**
 * Unit tests for custom error classes
 */

import { describe, it, expect } from 'vitest';
import {
  RAGError,
  ConfigurationError,
  IngestionError,
  EmbeddingError,
  VectorStoreError,
  RetrievalError,
  GenerationError,
  ValidationError,
  APIError,
  RateLimitError,
} from '../src/utils/errors.js';

describe('Custom Error Classes', () => {
  describe('RAGError', () => {
    it('should create a basic error', () => {
      const error = new RAGError('Test error');
      expect(error.message).toBe('Test error');
      expect(error.name).toBe('RAGError');
      expect(error.code).toBe('RAG_ERROR');
    });

    it('should include context', () => {
      const error = new RAGError('Test error', {
        context: { key: 'value' },
      });
      expect(error.context).toEqual({ key: 'value' });
    });

    it('should include cause', () => {
      const cause = new Error('Original error');
      const error = new RAGError('Test error', { cause });
      expect(error.cause).toBe(cause);
    });

    it('should convert to JSON', () => {
      const error = new RAGError('Test error', {
        code: 'TEST_ERROR',
        context: { key: 'value' },
      });
      const json = error.toJSON();
      expect(json.name).toBe('RAGError');
      expect(json.message).toBe('Test error');
      expect(json.code).toBe('TEST_ERROR');
      expect(json.context).toEqual({ key: 'value' });
    });
  });

  describe('ConfigurationError', () => {
    it('should create a configuration error', () => {
      const error = new ConfigurationError('Missing API key');
      expect(error.message).toBe('Missing API key');
      expect(error.code).toBe('CONFIG_ERROR');
      expect(error.name).toBe('ConfigurationError');
    });
  });

  describe('IngestionError', () => {
    it('should create an ingestion error', () => {
      const error = new IngestionError('Failed to process PDF');
      expect(error.message).toBe('Failed to process PDF');
      expect(error.code).toBe('INGESTION_ERROR');
      expect(error.name).toBe('IngestionError');
    });
  });

  describe('EmbeddingError', () => {
    it('should create an embedding error', () => {
      const error = new EmbeddingError('Failed to generate embeddings');
      expect(error.message).toBe('Failed to generate embeddings');
      expect(error.code).toBe('EMBEDDING_ERROR');
      expect(error.name).toBe('EmbeddingError');
    });
  });

  describe('VectorStoreError', () => {
    it('should create a vector store error', () => {
      const error = new VectorStoreError('Failed to connect to Qdrant');
      expect(error.message).toBe('Failed to connect to Qdrant');
      expect(error.code).toBe('VECTOR_STORE_ERROR');
      expect(error.name).toBe('VectorStoreError');
    });
  });

  describe('RetrievalError', () => {
    it('should create a retrieval error', () => {
      const error = new RetrievalError('Failed to retrieve results');
      expect(error.message).toBe('Failed to retrieve results');
      expect(error.code).toBe('RETRIEVAL_ERROR');
      expect(error.name).toBe('RetrievalError');
    });
  });

  describe('GenerationError', () => {
    it('should create a generation error', () => {
      const error = new GenerationError('Failed to generate response');
      expect(error.message).toBe('Failed to generate response');
      expect(error.code).toBe('GENERATION_ERROR');
      expect(error.name).toBe('GenerationError');
    });
  });

  describe('ValidationError', () => {
    it('should create a validation error', () => {
      const error = new ValidationError('Invalid input');
      expect(error.message).toBe('Invalid input');
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.name).toBe('ValidationError');
    });
  });

  describe('APIError', () => {
    it('should create an API error', () => {
      const error = new APIError('API request failed', {
        statusCode: 500,
        service: 'Jina AI',
      });
      expect(error.message).toBe('API request failed');
      expect(error.code).toBe('API_ERROR');
      expect(error.statusCode).toBe(500);
      expect(error.service).toBe('Jina AI');
    });

    it('should include service and status code in JSON', () => {
      const error = new APIError('API request failed', {
        statusCode: 500,
        service: 'Jina AI',
      });
      const json = error.toJSON();
      expect(json.statusCode).toBe(500);
      expect(json.service).toBe('Jina AI');
    });
  });

  describe('RateLimitError', () => {
    it('should create a rate limit error', () => {
      const error = new RateLimitError('Rate limit exceeded', {
        retryAfter: 60,
        service: 'Jina AI',
      });
      expect(error.message).toBe('Rate limit exceeded');
      expect(error.code).toBe('RATE_LIMIT_ERROR');
      expect(error.statusCode).toBe(429);
      expect(error.retryAfter).toBe(60);
      expect(error.service).toBe('Jina AI');
    });

    it('should include retry information in JSON', () => {
      const error = new RateLimitError('Rate limit exceeded', {
        retryAfter: 60,
        service: 'Jina AI',
      });
      const json = error.toJSON();
      expect(json.statusCode).toBe(429);
      expect(json.retryAfter).toBe(60);
      expect(json.service).toBe('Jina AI');
    });
  });
});

