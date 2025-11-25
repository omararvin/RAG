/**
 * Composite Embedder - Creates weighted composite embeddings from multiple document fields
 * Combines embeddings from content, keyphrases, questions, and entities
 */

import type { Chunk } from '../types/index.js';
import { Embedder } from './embedder.js';
import { logger } from '../utils/logger.js';
import { EmbeddingError } from '../utils/errors.js';

export interface CompositeEmbeddingWeights {
  content: number;      // Main content weight (default: 0.70)
  keyphrases: number;   // Keyphrases weight (default: 0.15)
  questions: number;    // Potential questions weight (default: 0.10)
  entities: number;     // Named entities weight (default: 0.05)
}

export interface CompositeEmbeddingOptions {
  weights?: Partial<CompositeEmbeddingWeights>;
  enabled?: boolean;
}

export class CompositeEmbedder {
  private embedder: Embedder;
  private weights: CompositeEmbeddingWeights;
  private enabled: boolean;

  constructor(embedder: Embedder, options: CompositeEmbeddingOptions = {}) {
    this.embedder = embedder;
    this.enabled = options.enabled ?? false;

    // Default weights (must sum to 1.0)
    this.weights = {
      content: 0.70,
      keyphrases: 0.15,
      questions: 0.10,
      entities: 0.05,
      ...options.weights,
    };

    // Validate weights sum to 1.0
    const sum = Object.values(this.weights).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 1.0) > 0.001) {
      logger.warn(`Composite embedding weights sum to ${sum}, normalizing to 1.0`);
      const factor = 1.0 / sum;
      this.weights = {
        content: this.weights.content * factor,
        keyphrases: this.weights.keyphrases * factor,
        questions: this.weights.questions * factor,
        entities: this.weights.entities * factor,
      };
    }

    logger.info('CompositeEmbedder initialized', {
      enabled: this.enabled,
      weights: this.weights,
    });
  }

  /**
   * Enable or disable composite embeddings
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Composite embeddings ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Update embedding weights
   */
  setWeights(weights: Partial<CompositeEmbeddingWeights>): void {
    this.weights = { ...this.weights, ...weights };
    
    // Normalize to sum to 1.0
    const sum = Object.values(this.weights).reduce((a, b) => a + b, 0);
    const factor = 1.0 / sum;
    this.weights = {
      content: this.weights.content * factor,
      keyphrases: this.weights.keyphrases * factor,
      questions: this.weights.questions * factor,
      entities: this.weights.entities * factor,
    };
    
    logger.info('Composite embedding weights updated', this.weights);
  }

  /**
   * Create composite embedding for a chunk
   */
  async createCompositeEmbedding(chunk: Chunk): Promise<Chunk> {
    if (!this.enabled) {
      // If disabled, just use standard embedding
      return chunk;
    }

    try {
      const enriched = chunk.metadata?.enriched;
      
      if (!enriched) {
        logger.warn(`Chunk ${chunk.id} has no enriched metadata, using standard embedding`);
        return chunk;
      }

      // Generate embeddings for each component
      const embeddings: { [key: string]: number[] } = {};

      // 1. Content embedding (always present)
      embeddings.content = chunk.embedding || await this.embedder.embedQuery(chunk.text);

      // 2. Keyphrases embedding
      if (enriched.keyphrases && enriched.keyphrases.length > 0) {
        const keyphrasesText = enriched.keyphrases.join(' ');
        embeddings.keyphrases = await this.embedder.embedQuery(keyphrasesText);
      }

      // 3. Questions embedding
      if (enriched.potentialQuestions && enriched.potentialQuestions.length > 0) {
        const questionsText = enriched.potentialQuestions.join(' ');
        embeddings.questions = await this.embedder.embedQuery(questionsText);
      }

      // 4. Entities embedding
      if (enriched.entities && enriched.entities.length > 0) {
        const entitiesText = enriched.entities.join(' ');
        embeddings.entities = await this.embedder.embedQuery(entitiesText);
      }

      // Create weighted composite embedding
      const compositeEmbedding = this.combineEmbeddings(embeddings);

      return {
        ...chunk,
        embedding: compositeEmbedding,
        metadata: {
          ...chunk.metadata,
          compositeComponents: Object.keys(embeddings),
        },
      };
    } catch (error) {
      logger.error('Error creating composite embedding:', error);
      throw new EmbeddingError(
        'Failed to create composite embedding',
        { chunkId: chunk.id },
        error as Error
      );
    }
  }

  /**
   * Create composite embeddings for multiple chunks
   */
  async createCompositeEmbeddings(chunks: Chunk[]): Promise<Chunk[]> {
    if (!this.enabled) {
      return chunks;
    }

    logger.info(`Creating composite embeddings for ${chunks.length} chunks`);
    
    const compositeChunks: Chunk[] = [];
    
    for (const chunk of chunks) {
      const composite = await this.createCompositeEmbedding(chunk);
      compositeChunks.push(composite);
    }
    
    logger.info(`Created ${compositeChunks.length} composite embeddings`);
    return compositeChunks;
  }

  /**
   * Combine multiple embeddings using weighted sum
   */
  private combineEmbeddings(embeddings: { [key: string]: number[] }): number[] {
    const dimension = embeddings.content.length;
    const composite = new Array(dimension).fill(0);

    // Weighted sum of all available embeddings
    for (const [component, embedding] of Object.entries(embeddings)) {
      const weight = this.weights[component as keyof CompositeEmbeddingWeights] || 0;
      
      for (let i = 0; i < dimension; i++) {
        composite[i] += embedding[i] * weight;
      }
    }

    // Normalize the composite embedding
    const magnitude = Math.sqrt(composite.reduce((sum, val) => sum + val * val, 0));
    return composite.map(val => val / magnitude);
  }
}

