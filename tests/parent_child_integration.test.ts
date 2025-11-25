/**
 * Parent-Child Chunking Integration Tests
 * Tests the integration of parent-child chunking with processors
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { PDFProcessor } from '../src/ingest/pdf_processor.js';
import { WebScraper } from '../src/ingest/web_scraper.js';
import { VideoProcessor } from '../src/ingest/video_processor.js';
import { MultiModalRAG } from '../src/index.js';

describe('Parent-Child Chunking Integration', () => {
  describe('PDFProcessor with Parent-Child Chunking', () => {
    it('should initialize with parent-child chunking enabled', () => {
      const processor = new PDFProcessor({
        useParentChildChunking: true,
      });

      expect(processor).toBeDefined();
    });

    it('should initialize with custom parent-child options', () => {
      const processor = new PDFProcessor({
        useParentChildChunking: true,
        parentChildOptions: {
          mode: 'full-doc',
          parentChunkSize: 2048,
          childChunkSize: 512,
        },
      });

      expect(processor).toBeDefined();
    });

    it('should initialize without parent-child chunking by default', () => {
      const processor = new PDFProcessor();
      expect(processor).toBeDefined();
    });
  });

  describe('WebScraper with Parent-Child Chunking', () => {
    it('should initialize with parent-child chunking enabled', () => {
      const scraper = new WebScraper({
        useParentChildChunking: true,
      });

      expect(scraper).toBeDefined();
    });

    it('should initialize with custom parent-child options', () => {
      const scraper = new WebScraper({
        useParentChildChunking: true,
        parentChildOptions: {
          mode: 'paragraph',
          parentChunkSize: 1024,
          childChunkSize: 256,
        },
      });

      expect(scraper).toBeDefined();
    });

    it('should initialize without parent-child chunking by default', () => {
      const scraper = new WebScraper();
      expect(scraper).toBeDefined();
    });
  });

  describe('VideoProcessor with Parent-Child Chunking', () => {
    it('should initialize with parent-child chunking enabled', () => {
      const processor = new VideoProcessor({
        useParentChildChunking: true,
      });

      expect(processor).toBeDefined();
    });

    it('should initialize with custom parent-child options', () => {
      const processor = new VideoProcessor({
        useParentChildChunking: true,
        parentChildOptions: {
          mode: 'full-doc',
          parentChunkSize: 2048,
          childChunkSize: 512,
        },
      });

      expect(processor).toBeDefined();
    });

    it('should initialize without parent-child chunking by default', () => {
      const processor = new VideoProcessor();
      expect(processor).toBeDefined();
    });
  });

  describe('MultiModalRAG with Parent-Child Chunking', () => {
    it('should initialize with parent-child chunking for all processors', () => {
      const rag = new MultiModalRAG({
        pdfProcessor: {
          useParentChildChunking: true,
        },
        videoProcessor: {
          useParentChildChunking: true,
        },
        webScraper: {
          useParentChildChunking: true,
        },
      });

      expect(rag).toBeDefined();
    });

    it('should initialize with mixed configurations', () => {
      const rag = new MultiModalRAG({
        pdfProcessor: {
          useParentChildChunking: true,
          parentChildOptions: {
            mode: 'paragraph',
            parentChunkSize: 1024,
            childChunkSize: 256,
          },
        },
        videoProcessor: {
          useParentChildChunking: false,
        },
        webScraper: {
          useParentChildChunking: true,
        },
      });

      expect(rag).toBeDefined();
    });

    it('should initialize without parent-child chunking by default', () => {
      const rag = new MultiModalRAG();
      expect(rag).toBeDefined();
    });
  });
});

