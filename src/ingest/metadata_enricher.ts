/**
 * Metadata Enricher - Extracts keyphrases, entities, and generates potential questions
 * Enhances chunks with additional metadata for better retrieval
 */

import Anthropic from '@anthropic-ai/sdk';
import type { Chunk } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { IngestionError } from '../utils/errors.js';

export interface EnrichedMetadata {
  keyphrases: string[];        // Key topics/concepts
  entities: string[];          // Named entities (people, orgs, locations)
  potentialQuestions: string[]; // Questions this chunk could answer
  summary?: string;            // Brief summary (optional)
}

export interface MetadataEnricherOptions {
  extractKeyphrases?: boolean;
  extractEntities?: boolean;
  generateQuestions?: boolean;
  generateSummary?: boolean;
  maxKeyphrases?: number;
  maxEntities?: number;
  maxQuestions?: number;
}

export class MetadataEnricher {
  private anthropic: Anthropic;
  private options: Required<MetadataEnricherOptions>;

  constructor(options: MetadataEnricherOptions = {}) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });

    this.options = {
      extractKeyphrases: options.extractKeyphrases ?? true,
      extractEntities: options.extractEntities ?? true,
      generateQuestions: options.generateQuestions ?? true,
      generateSummary: options.generateSummary ?? false,
      maxKeyphrases: options.maxKeyphrases ?? 5,
      maxEntities: options.maxEntities ?? 5,
      maxQuestions: options.maxQuestions ?? 3,
    };

    logger.info('MetadataEnricher initialized', this.options);
  }

  /**
   * Enrich a chunk with metadata
   */
  async enrichChunk(chunk: Chunk): Promise<Chunk> {
    try {
      const metadata = await this.extractMetadata(chunk.text);
      
      return {
        ...chunk,
        metadata: {
          ...chunk.metadata,
          enriched: metadata,
        },
      };
    } catch (error) {
      logger.error('Error enriching chunk:', error);
      throw new IngestionError(
        'Failed to enrich chunk with metadata',
        { chunkId: chunk.id },
        error as Error
      );
    }
  }

  /**
   * Enrich multiple chunks in batch
   */
  async enrichChunks(chunks: Chunk[]): Promise<Chunk[]> {
    logger.info(`Enriching ${chunks.length} chunks with metadata`);
    
    const enrichedChunks: Chunk[] = [];
    
    for (const chunk of chunks) {
      try {
        const enriched = await this.enrichChunk(chunk);
        enrichedChunks.push(enriched);
      } catch (error) {
        logger.warn(`Failed to enrich chunk ${chunk.id}, using original`, error);
        enrichedChunks.push(chunk);
      }
    }
    
    logger.info(`Successfully enriched ${enrichedChunks.length}/${chunks.length} chunks`);
    return enrichedChunks;
  }

  /**
   * Extract all metadata from text using LLM
   */
  private async extractMetadata(text: string): Promise<EnrichedMetadata> {
    const prompt = this.buildExtractionPrompt(text);
    
    const response = await this.anthropic.messages.create({
      model: config.anthropic.model,
      max_tokens: 1000,
      temperature: 0.3,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new IngestionError('Unexpected response type from LLM');
    }

    return this.parseMetadataResponse(content.text);
  }

  /**
   * Build prompt for metadata extraction
   */
  private buildExtractionPrompt(text: string): string {
    const tasks: string[] = [];
    
    if (this.options.extractKeyphrases) {
      tasks.push(`1. Extract ${this.options.maxKeyphrases} key phrases or topics`);
    }
    
    if (this.options.extractEntities) {
      tasks.push(`2. Extract ${this.options.maxEntities} named entities (people, organizations, locations)`);
    }
    
    if (this.options.generateQuestions) {
      tasks.push(`3. Generate ${this.options.maxQuestions} questions this text could answer`);
    }
    
    if (this.options.generateSummary) {
      tasks.push('4. Write a brief 1-sentence summary');
    }

    return `Analyze the following text and extract metadata in JSON format:

${tasks.join('\n')}

Text:
"""
${text}
"""

Respond with ONLY a JSON object in this exact format:
{
  "keyphrases": ["phrase1", "phrase2", ...],
  "entities": ["entity1", "entity2", ...],
  "potentialQuestions": ["question1?", "question2?", ...],
  "summary": "brief summary"
}`;
  }

  /**
   * Parse LLM response into structured metadata
   */
  private parseMetadataResponse(response: string): EnrichedMetadata {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);
      
      return {
        keyphrases: parsed.keyphrases || [],
        entities: parsed.entities || [],
        potentialQuestions: parsed.potentialQuestions || [],
        summary: parsed.summary,
      };
    } catch (error) {
      logger.error('Error parsing metadata response:', error);
      return {
        keyphrases: [],
        entities: [],
        potentialQuestions: [],
      };
    }
  }
}

