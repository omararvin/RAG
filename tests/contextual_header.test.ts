/**
 * Unit tests for ContextualHeaderGenerator
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContextualHeaderGenerator } from '../src/ingest/contextual_header.js';
import type { Chunk } from '../src/types/index.js';

describe('ContextualHeaderGenerator', () => {
  let generator: ContextualHeaderGenerator;

  beforeEach(() => {
    generator = new ContextualHeaderGenerator();
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const gen = new ContextualHeaderGenerator();
      expect(gen).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const gen = new ContextualHeaderGenerator({
        includeTitle: false,
        includeSource: false,
        separator: '\n---\n',
      });
      expect(gen).toBeDefined();
    });
  });

  describe('addHeader() - PDF chunks', () => {
    it('should add header to PDF chunk', () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'This is a test chunk from a PDF document.',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'Test Document',
          author: 'Test Author',
          pageNumber: 5,
          filePath: '/path/to/test.pdf',
          chunkIndex: 0,
          totalChunks: 10,
          createdAt: new Date(),
        },
      };

      const result = generator.addHeader(chunk);

      expect(result.text).toContain('# Document Context');
      expect(result.text).toContain('Document: Test Document');
      expect(result.text).toContain('Source Type: pdf');
      expect(result.text).toContain('Page: 5');
      expect(result.text).toContain('This is a test chunk');
      expect(result.metadata.hasContextualHeader).toBe(true);
    });

    it('should handle PDF chunk without page number', () => {
      const chunk: Chunk = {
        id: 'test-2',
        text: 'Test content',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'Test Doc',
          filePath: '/path/to/test.pdf',
          chunkIndex: 3,
          totalChunks: 10,
          createdAt: new Date(),
        },
      };

      const result = generator.addHeader(chunk);

      expect(result.text).toContain('Chunk: 4'); // chunkIndex + 1
    });
  });

  describe('addHeader() - Video chunks', () => {
    it('should add header to video chunk with timestamp', () => {
      const chunk: Chunk = {
        id: 'test-3',
        text: 'Video transcript content',
        metadata: {
          sourceType: 'video',
          sourceId: 'test.mp4',
          title: 'Test Video',
          timestampStart: 125, // 2:05
          timestampEnd: 185,   // 3:05
          duration: 600,
          filePath: '/path/to/test.mp4',
          chunkIndex: 2,
          totalChunks: 10,
          createdAt: new Date(),
        },
      };

      const result = generator.addHeader(chunk);

      expect(result.text).toContain('Document: Test Video');
      expect(result.text).toContain('Source Type: video');
      expect(result.text).toContain('Timestamp: 2:05');
      expect(result.metadata.hasContextualHeader).toBe(true);
    });

    it('should format timestamp with hours correctly', () => {
      const chunk: Chunk = {
        id: 'test-4',
        text: 'Long video content',
        metadata: {
          sourceType: 'video',
          sourceId: 'long.mp4',
          title: 'Long Video',
          timestampStart: 3665, // 1:01:05
          timestampEnd: 3725,
          duration: 7200,
          filePath: '/path/to/long.mp4',
          chunkIndex: 0,
          totalChunks: 20,
          createdAt: new Date(),
        },
      };

      const result = generator.addHeader(chunk);

      expect(result.text).toContain('Timestamp: 1:01:05');
    });
  });

  describe('addHeader() - Web chunks', () => {
    it('should add header to web chunk', () => {
      const chunk: Chunk = {
        id: 'test-5',
        text: 'Web article content',
        metadata: {
          sourceType: 'web',
          sourceId: 'https://example.com/article',
          title: 'Test Article',
          url: 'https://example.com/article',
          domain: 'example.com',
          chunkIndex: 1,
          totalChunks: 5,
          createdAt: new Date(),
        },
      };

      const result = generator.addHeader(chunk);

      expect(result.text).toContain('Document: Test Article');
      expect(result.text).toContain('Source Type: web');
      expect(result.text).toContain('Domain: example.com');
      expect(result.metadata.hasContextualHeader).toBe(true);
    });
  });

  describe('addHeaders() - Multiple chunks', () => {
    it('should add headers to multiple chunks', () => {
      const chunks: Chunk[] = [
        {
          id: 'test-6',
          text: 'Chunk 1',
          metadata: {
            sourceType: 'pdf',
            sourceId: 'test.pdf',
            title: 'Test',
            pageNumber: 1,
            filePath: '/test.pdf',
            chunkIndex: 0,
            totalChunks: 3,
            createdAt: new Date(),
          },
        },
        {
          id: 'test-7',
          text: 'Chunk 2',
          metadata: {
            sourceType: 'pdf',
            sourceId: 'test.pdf',
            title: 'Test',
            pageNumber: 2,
            filePath: '/test.pdf',
            chunkIndex: 1,
            totalChunks: 3,
            createdAt: new Date(),
          },
        },
      ];

      const results = generator.addHeaders(chunks);

      expect(results).toHaveLength(2);
      expect(results[0].metadata.hasContextualHeader).toBe(true);
      expect(results[1].metadata.hasContextualHeader).toBe(true);
      expect(results[0].text).toContain('Page: 1');
      expect(results[1].text).toContain('Page: 2');
    });
  });

  describe('Custom options', () => {
    it('should respect includeTitle option', () => {
      const gen = new ContextualHeaderGenerator({ includeTitle: false });
      const chunk: Chunk = {
        id: 'test-8',
        text: 'Test',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'Should Not Appear',
          pageNumber: 1,
          filePath: '/test.pdf',
          chunkIndex: 0,
          totalChunks: 1,
          createdAt: new Date(),
        },
      };

      const result = gen.addHeader(chunk);

      expect(result.text).not.toContain('Should Not Appear');
      expect(result.text).toContain('Source Type: pdf');
    });

    it('should respect custom separator', () => {
      const gen = new ContextualHeaderGenerator({ separator: '\n---\n' });
      const chunk: Chunk = {
        id: 'test-9',
        text: 'Content',
        metadata: {
          sourceType: 'pdf',
          sourceId: 'test.pdf',
          title: 'Test',
          pageNumber: 1,
          filePath: '/test.pdf',
          chunkIndex: 0,
          totalChunks: 1,
          createdAt: new Date(),
        },
      };

      const result = gen.addHeader(chunk);

      expect(result.text).toContain('\n---\n');
    });
  });
});

