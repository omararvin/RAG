/**
 * Unit tests for helper functions
 */

import { describe, it, expect } from 'vitest';
import {
  generateChunkId,
  formatCitation,
  formatTimestamp,
  batchArray,
  truncateText,
  extractDomain,
  isValidUrl,
  estimateTokenCount,
} from '../src/utils/helpers.js';
import type { PDFMetadata, VideoMetadata, WebMetadata } from '../src/types/index.js';

describe('Helper Functions', () => {
  describe('generateChunkId', () => {
    it('should generate a unique ID', () => {
      const id1 = generateChunkId('source1', 0);
      const id2 = generateChunkId('source1', 1);
      const id3 = generateChunkId('source2', 0);

      expect(id1).toBeDefined();
      expect(id1).not.toBe(id2);
      expect(id1).not.toBe(id3);
      expect(id1.length).toBe(16);
    });
  });

  describe('formatCitation', () => {
    it('should format PDF citation', () => {
      const metadata: PDFMetadata = {
        sourceType: 'pdf',
        sourceId: 'test.pdf',
        title: 'Test Document',
        pageNumber: 42,
        filePath: '/path/to/test.pdf',
        chunkIndex: 0,
        totalChunks: 10,
        createdAt: new Date(),
      };

      const citation = formatCitation(metadata);
      expect(citation).toBe('[Test Document, p. 42]');
    });

    it('should format video citation', () => {
      const metadata: VideoMetadata = {
        sourceType: 'video',
        sourceId: 'test.mp4',
        title: 'Test Video',
        timestampStart: 125,
        timestampEnd: 155,
        duration: 300,
        filePath: '/path/to/test.mp4',
        chunkIndex: 0,
        totalChunks: 10,
        createdAt: new Date(),
      };

      const citation = formatCitation(metadata);
      expect(citation).toBe('[Test Video, 2:05-2:35]');
    });

    it('should format web citation', () => {
      const metadata: WebMetadata = {
        sourceType: 'web',
        sourceId: 'https://example.com/article',
        title: 'Test Article',
        url: 'https://example.com/article',
        domain: 'example.com',
        chunkIndex: 0,
        totalChunks: 10,
        createdAt: new Date(),
      };

      const citation = formatCitation(metadata);
      expect(citation).toBe('[Test Article](https://example.com/article)');
    });
  });

  describe('formatTimestamp', () => {
    it('should format seconds to MM:SS', () => {
      expect(formatTimestamp(65)).toBe('1:05');
      expect(formatTimestamp(125)).toBe('2:05');
    });

    it('should format seconds to HH:MM:SS', () => {
      expect(formatTimestamp(3665)).toBe('1:01:05');
      expect(formatTimestamp(7325)).toBe('2:02:05');
    });
  });

  describe('batchArray', () => {
    it('should batch array into chunks', () => {
      const array = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const batches = batchArray(array, 3);

      expect(batches).toEqual([
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
        [10],
      ]);
    });
  });

  describe('truncateText', () => {
    it('should truncate long text', () => {
      const text = 'This is a very long text that should be truncated';
      const truncated = truncateText(text, 20);

      expect(truncated).toBe('This is a very lo...');
      expect(truncated.length).toBe(20);
    });

    it('should not truncate short text', () => {
      const text = 'Short text';
      const truncated = truncateText(text, 20);

      expect(truncated).toBe(text);
    });
  });

  describe('extractDomain', () => {
    it('should extract domain from URL', () => {
      expect(extractDomain('https://example.com/path')).toBe('example.com');
      expect(extractDomain('http://www.example.com')).toBe('www.example.com');
    });

    it('should return unknown for invalid URL', () => {
      expect(extractDomain('not a url')).toBe('unknown');
    });
  });

  describe('isValidUrl', () => {
    it('should validate URLs', () => {
      expect(isValidUrl('https://example.com')).toBe(true);
      expect(isValidUrl('http://example.com')).toBe(true);
      expect(isValidUrl('not a url')).toBe(false);
    });
  });

  describe('estimateTokenCount', () => {
    it('should estimate token count', () => {
      const text = 'This is a test text with approximately twenty characters';
      const tokens = estimateTokenCount(text);

      expect(tokens).toBeGreaterThan(0);
      expect(tokens).toBeLessThan(text.length);
    });
  });
});

