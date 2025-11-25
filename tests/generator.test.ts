/**
 * Unit tests for Generator class
 */

import { describe, it, expect, vi, beforeEach, afterEach, Mock } from 'vitest';
import { Generator } from '../src/generate/generator.js';
import { GenerationError } from '../src/utils/errors.js';
import type { SearchResult, Chunk, PDFMetadata } from '../src/types/index.js';

// Create mock function
const mockCreate = vi.fn();

// Mock Anthropic SDK
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: class MockAnthropic {
      messages = {
        create: mockCreate,
      };
    },
  };
});

describe('Generator', () => {
  let generator: Generator;

  // Sample search results for testing
  const sampleSearchResults: SearchResult[] = [
    {
      chunk: {
        id: 'chunk-1',
        text: 'RAG stands for Retrieval-Augmented Generation. It combines information retrieval with text generation.',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'RAG Introduction',
          author: 'Test Author',
          pageNumber: 1,
          filePath: 'test.pdf',
          chunkIndex: 0,
          totalChunks: 1,
          createdAt: new Date(),
        } as PDFMetadata,
      } as Chunk,
      score: 0.95,
    },
    {
      chunk: {
        id: 'chunk-2',
        text: 'RAG systems improve LLM accuracy by providing relevant context from external knowledge bases.',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'RAG Introduction',
          author: 'Test Author',
          pageNumber: 2,
          filePath: 'test.pdf',
          chunkIndex: 1,
          totalChunks: 1,
          createdAt: new Date(),
        } as PDFMetadata,
      } as Chunk,
      score: 0.88,
    },
  ];

  beforeEach(() => {
    // Clear all mocks before each test
    vi.clearAllMocks();

    // Create a new generator instance
    generator = new Generator();
  });

  describe('Initialization', () => {
    it('should initialize with Anthropic client', () => {
      expect(generator).toBeDefined();
      expect(generator).toBeInstanceOf(Generator);
    });
  });

  describe('generate()', () => {
    it('should generate a response with citations', async () => {
      // Mock successful response
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'RAG stands for Retrieval-Augmented Generation [Source 1]. It improves LLM accuracy [Source 2].',
          },
        ],
      });

      const result = await generator.generate('What is RAG?', sampleSearchResults);

      expect(result).toBeDefined();
      expect(result.answer).toContain('Retrieval-Augmented Generation');
      expect(result.sources).toHaveLength(2);
      expect(result.citations).toHaveLength(2);
      expect(result.metadata.generationTime).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty search results', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: "I don't have enough information to answer this question based on the provided sources.",
          },
        ],
      });

      const result = await generator.generate('What is RAG?', []);

      expect(result).toBeDefined();
      expect(result.answer).toContain("don't have enough information");
      expect(result.sources).toHaveLength(0);
      expect(result.citations).toHaveLength(0);
    });

    it('should throw GenerationError on API failure', async () => {
      mockCreate.mockRejectedValue(new Error('API Error'));

      await expect(
        generator.generate('What is RAG?', sampleSearchResults)
      ).rejects.toThrow(GenerationError);
    });

    it('should include error context in GenerationError', async () => {
      mockCreate.mockRejectedValue(new Error('API Error'));

      try {
        await generator.generate('What is RAG?', sampleSearchResults);
        expect.fail('Should have thrown GenerationError');
      } catch (error) {
        expect(error).toBeInstanceOf(GenerationError);
        const genError = error as GenerationError;
        expect(genError.context).toBeDefined();
        expect(genError.context?.question).toBe('What is RAG?');
        expect(genError.context?.searchResultsCount).toBe(2);
      }
    });

    it('should respect generation options', async () => {
      mockCreate.mockResolvedValue({
        content: [{ type: 'text', text: 'Test response' }],
      });

      await generator.generate('Test question', sampleSearchResults, {
        maxTokens: 1000,
        temperature: 0.5,
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          max_tokens: 1000,
          temperature: 0.5,
        })
      );
    });

    it('should extract multiple citations correctly', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'RAG [Source 1] improves accuracy [Source 2]. Both sources [Source 1] [Source 2] agree.',
          },
        ],
      });

      const result = await generator.generate('What is RAG?', sampleSearchResults);

      expect(result.citations).toHaveLength(2);
      expect(result.citations[0].text).toBe('[Source 1]');
      expect(result.citations[1].text).toBe('[Source 2]');
    });
  });

  describe('generateStream()', () => {
    it('should generate streaming response with citations', async () => {
      // Mock streaming response
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'RAG stands for ' } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Retrieval-Augmented Generation ' } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: '[Source 1].' } };
        },
      };

      mockCreate.mockResolvedValue(mockStream);

      const chunks: string[] = [];
      const onChunk = (chunk: string) => chunks.push(chunk);

      const result = await generator.generateStream('What is RAG?', sampleSearchResults, onChunk);

      expect(result).toBeDefined();
      expect(result.answer).toContain('Retrieval-Augmented Generation');
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks.join('')).toBe(result.answer);
      expect(result.citations).toHaveLength(1);
    });

    it('should throw GenerationError on streaming failure', async () => {
      mockCreate.mockRejectedValue(new Error('Streaming Error'));

      await expect(
        generator.generateStream('What is RAG?', sampleSearchResults, () => {})
      ).rejects.toThrow(GenerationError);
    });

    it('should call onChunk for each text delta', async () => {
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'chunk1' } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'chunk2' } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'chunk3' } };
        },
      };

      mockCreate.mockResolvedValue(mockStream);

      const onChunk = vi.fn();
      await generator.generateStream('Test', sampleSearchResults, onChunk);

      expect(onChunk).toHaveBeenCalledTimes(3);
      expect(onChunk).toHaveBeenNthCalledWith(1, 'chunk1');
      expect(onChunk).toHaveBeenNthCalledWith(2, 'chunk2');
      expect(onChunk).toHaveBeenNthCalledWith(3, 'chunk3');
    });
  });

  describe('summarize()', () => {
    it('should generate a summary of documents', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'Summary: RAG is a technique that combines retrieval and generation to improve LLM accuracy.',
          },
        ],
      });

      const summary = await generator.summarize(sampleSearchResults);

      expect(summary).toBeDefined();
      expect(summary).toContain('RAG');
      expect(summary).toContain('retrieval');
      expect(summary).toContain('generation');
    });

    it('should throw GenerationError on summarization failure', async () => {
      mockCreate.mockRejectedValue(new Error('Summarization Error'));

      await expect(
        generator.summarize(sampleSearchResults)
      ).rejects.toThrow(GenerationError);
    });

    it('should respect summarization options', async () => {
      mockCreate.mockResolvedValue({
        content: [{ type: 'text', text: 'Summary' }],
      });

      await generator.summarize(sampleSearchResults, {
        maxTokens: 500,
        temperature: 0.7,
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          max_tokens: 500,
          temperature: 0.7,
        })
      );
    });
  });

  describe('Citation Extraction', () => {
    it('should extract citations with correct source numbers', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'First point [Source 1]. Second point [Source 2].',
          },
        ],
      });

      const result = await generator.generate('Test', sampleSearchResults);

      expect(result.citations).toHaveLength(2);
      expect(result.citations[0].source).toEqual(sampleSearchResults[0].chunk.metadata);
      expect(result.citations[1].source).toEqual(sampleSearchResults[1].chunk.metadata);
    });

    it('should avoid duplicate citations', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'Point 1 [Source 1]. Point 2 [Source 1]. Point 3 [Source 1].',
          },
        ],
      });

      const result = await generator.generate('Test', sampleSearchResults);

      expect(result.citations).toHaveLength(1);
    });

    it('should ignore invalid source numbers', async () => {
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: 'Valid [Source 1]. Invalid [Source 99]. Another invalid [Source 0].',
          },
        ],
      });

      const result = await generator.generate('Test', sampleSearchResults);

      expect(result.citations).toHaveLength(1);
      expect(result.citations[0].text).toBe('[Source 1]');
    });
  });

  describe('Context Building', () => {
    it('should build context with source numbers and citations', async () => {
      mockCreate.mockImplementation((params: any) => {
        const prompt = params.messages[0].content;

        // Verify context includes source numbers
        expect(prompt).toContain('[Source 1');
        expect(prompt).toContain('[Source 2');

        // Verify context includes chunk text
        expect(prompt).toContain('Retrieval-Augmented Generation');
        expect(prompt).toContain('improve LLM accuracy');

        return Promise.resolve({
          content: [{ type: 'text', text: 'Test response' }],
        });
      });

      await generator.generate('Test', sampleSearchResults);

      expect(mockCreate).toHaveBeenCalled();
    });
  });
});

