/**
 * Tests for Web Search Provider (CRAG component)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WebSearchProvider } from '../src/retrieve/web_search_provider.js';
import axios from 'axios';

// Mock axios
vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

const mockedAxios = axios as any;

describe('WebSearchProvider', () => {
  let provider: WebSearchProvider;

  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();
    
    provider = new WebSearchProvider();
  });

  describe('Initialization', () => {
    it('should initialize successfully', () => {
      expect(provider).toBeDefined();
    });
  });

  describe('search()', () => {
    it('should perform web search and return results', async () => {
      const mockResponse = {
        data: {
          code: 200,
          status: 20000,
          data: [
            {
              title: 'Test Result 1',
              description: 'Description 1',
              url: 'https://example.com/1',
              content: 'Content 1',
              usage: { tokens: 100 },
            },
            {
              title: 'Test Result 2',
              description: 'Description 2',
              url: 'https://example.com/2',
              content: 'Content 2',
              usage: { tokens: 150 },
            },
          ],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const results = await provider.search('test query');

      expect(results).toHaveLength(2);
      expect(results[0].chunk.metadata.title).toBe('Test Result 1');
      expect(results[0].chunk.metadata.sourceType).toBe('web');
      expect(results[0].score).toBe(1.0);
      expect(results[1].score).toBe(0.9);
    });

    it('should respect maxResults option', async () => {
      const mockResponse = {
        data: {
          code: 200,
          status: 20000,
          data: [
            {
              title: 'Test Result',
              description: 'Description',
              url: 'https://example.com',
              content: 'Content',
              usage: { tokens: 100 },
            },
          ],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      await provider.search('test query', { maxResults: 1 });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://s.jina.ai/',
        expect.objectContaining({
          num: 1,
        }),
        expect.any(Object)
      );
    });

    it('should use description when includeContent is false', async () => {
      const mockResponse = {
        data: {
          code: 200,
          status: 20000,
          data: [
            {
              title: 'Test Result',
              description: 'Short description',
              url: 'https://example.com',
              content: 'Long content',
              usage: { tokens: 100 },
            },
          ],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const results = await provider.search('test query', { includeContent: false });

      expect(results[0].chunk.text).toBe('Short description');
    });

    it('should handle empty results', async () => {
      const mockResponse = {
        data: {
          code: 200,
          status: 20000,
          data: [],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const results = await provider.search('test query');

      expect(results).toHaveLength(0);
    });

    it('should throw error on API failure', async () => {
      mockedAxios.post.mockRejectedValue(new Error('API Error'));

      await expect(provider.search('test query')).rejects.toThrow();
    });

    it('should throw error on non-200 response code', async () => {
      const mockResponse = {
        data: {
          code: 400,
          status: 40000,
          data: [],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      await expect(provider.search('test query')).rejects.toThrow();
    });

    it('should set correct headers', async () => {
      const mockResponse = {
        data: {
          code: 200,
          status: 20000,
          data: [],
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      await provider.search('test query', { 
        returnFormat: 'text',
        noCache: true,
      });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://s.jina.ai/',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': expect.stringContaining('Bearer'),
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Return-Format': 'text',
            'X-No-Cache': 'true',
          }),
        })
      );
    });
  });

  describe('getUrlContent()', () => {
    it('should fetch content from URL', async () => {
      const mockContent = '# Test Content\n\nThis is test content.';
      mockedAxios.get.mockResolvedValue({ data: mockContent });

      const content = await provider.getUrlContent('https://example.com');

      expect(content).toBe(mockContent);
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://r.jina.ai/https://example.com',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': expect.stringContaining('Bearer'),
            'X-Return-Format': 'markdown',
          }),
        })
      );
    });

    it('should throw error on fetch failure', async () => {
      mockedAxios.get.mockRejectedValue(new Error('Fetch Error'));

      await expect(
        provider.getUrlContent('https://example.com')
      ).rejects.toThrow();
    });
  });
});

