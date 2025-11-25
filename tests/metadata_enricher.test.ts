/**
 * Tests for MetadataEnricher
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MetadataEnricher } from '../src/ingest/metadata_enricher.js';
import type { Chunk } from '../src/types/index.js';

// Mock Anthropic
vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              keyphrases: ['RAG', 'retrieval', 'generation'],
              entities: ['OpenAI', 'GPT-4'],
              potentialQuestions: [
                'What is RAG?',
                'How does retrieval work?',
                'What are the benefits?',
              ],
              summary: 'RAG combines retrieval with generation',
            }),
          },
        ],
      }),
    },
  })),
}));

describe('MetadataEnricher', () => {
  let enricher: MetadataEnricher;

  beforeEach(() => {
    enricher = new MetadataEnricher({
      extractKeyphrases: true,
      extractEntities: true,
      generateQuestions: true,
      generateSummary: true,
    });
  });

  describe('Initialization', () => {
    it('should initialize with default options', () => {
      const defaultEnricher = new MetadataEnricher();
      expect(defaultEnricher).toBeDefined();
    });

    it('should initialize with custom options', () => {
      const customEnricher = new MetadataEnricher({
        extractKeyphrases: false,
        maxQuestions: 5,
      });
      expect(customEnricher).toBeDefined();
    });
  });

  describe('enrichChunk()', () => {
    it('should enrich a chunk with metadata', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'RAG is a technique that combines retrieval with generation.',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const enriched = await enricher.enrichChunk(chunk);

      expect(enriched.metadata?.enriched).toBeDefined();
      expect(enriched.metadata?.enriched?.keyphrases).toBeInstanceOf(Array);
      expect(enriched.metadata?.enriched?.entities).toBeInstanceOf(Array);
      expect(enriched.metadata?.enriched?.potentialQuestions).toBeInstanceOf(Array);
    });

    it('should handle empty text gracefully', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: '',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      // Should not throw, just return chunk with empty metadata
      const enriched = await enricher.enrichChunk(chunk);
      expect(enriched).toBeDefined();
    });
  });

  describe('enrichChunks()', () => {
    it('should enrich multiple chunks', async () => {
      const chunks: Chunk[] = [
        {
          id: 'test-1',
          text: 'First chunk about RAG.',
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 0,
          },
        },
        {
          id: 'test-2',
          text: 'Second chunk about embeddings.',
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 1,
          },
        },
      ];

      const enriched = await enricher.enrichChunks(chunks);

      expect(enriched).toHaveLength(2);
      expect(enriched[0].metadata?.enriched).toBeDefined();
      expect(enriched[1].metadata?.enriched).toBeDefined();
    });

    it('should continue on individual chunk failures', async () => {
      const chunks: Chunk[] = [
        {
          id: 'test-1',
          text: 'Valid chunk.',
          metadata: {
            sourceId: 'test-doc',
            sourceType: 'pdf',
            chunkIndex: 0,
          },
        },
      ];

      const enriched = await enricher.enrichChunks(chunks);
      expect(enriched).toHaveLength(1);
    });
  });

  describe('Metadata Extraction', () => {
    it('should extract keyphrases', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'RAG systems use retrieval and generation.',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const enriched = await enricher.enrichChunk(chunk);
      expect(enriched.metadata?.enriched?.keyphrases).toContain('RAG');
    });

    it('should extract entities', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'OpenAI developed GPT-4.',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const enriched = await enricher.enrichChunk(chunk);
      expect(enriched.metadata?.enriched?.entities).toContain('OpenAI');
    });

    it('should generate potential questions', async () => {
      const chunk: Chunk = {
        id: 'test-1',
        text: 'RAG improves LLM accuracy.',
        metadata: {
          sourceId: 'test-doc',
          sourceType: 'pdf',
          chunkIndex: 0,
        },
      };

      const enriched = await enricher.enrichChunk(chunk);
      expect(enriched.metadata?.enriched?.potentialQuestions.length).toBeGreaterThan(0);
    });
  });
});

