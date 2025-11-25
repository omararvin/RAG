/**
 * Query Classifier - Classifies queries by type and intent
 * Routes queries to optimal retrieval strategies based on classification
 * 
 * Query Types:
 * - Factual: Who, what, when, where questions (e.g., "Who is the CEO?")
 * - Analytical: Why, how questions requiring reasoning (e.g., "Why did sales decline?")
 * - Comparative: Compare/contrast questions (e.g., "Compare X and Y")
 * - Exploratory: Explain, describe questions (e.g., "Explain how RAG works")
 * - Procedural: Step-by-step instructions (e.g., "How to install X?")
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { RetrievalError } from '../utils/errors.js';

export type QueryType = 'factual' | 'analytical' | 'comparative' | 'exploratory' | 'procedural';

export interface QueryClassification {
  type: QueryType;
  confidence: number; // 0-1
  reasoning: string;
  suggestedTopK: number;
  suggestedStrategy: {
    useHybridSearch: boolean;
    useQueryExpansion: boolean;
    useHyDE: boolean;
    useContextualCompression: boolean;
  };
}

export class QueryClassifier {
  private anthropic: Anthropic;
  private model: string;
  private enabled: boolean;
  private cache: Map<string, QueryClassification>;

  constructor(enabled: boolean = false) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = config.anthropic.model;
    this.enabled = enabled;
    this.cache = new Map();
  }

  /**
   * Classify a query and suggest optimal retrieval strategy
   */
  async classify(query: string): Promise<QueryClassification> {
    if (!this.enabled) {
      // Return default classification when disabled
      return this.getDefaultClassification();
    }

    // Check cache first
    const cached = this.cache.get(query);
    if (cached) {
      logger.debug(`Using cached classification for query: "${query}"`);
      return cached;
    }

    try {
      logger.debug(`Classifying query: "${query}"`);

      const classification = await retryWithBackoff(
        () => this.performClassification(query),
        2,
        1000
      );

      // Cache the result
      this.cache.set(query, classification);

      logger.info(`Query classified as: ${classification.type} (confidence: ${classification.confidence.toFixed(2)})`);

      return classification;
    } catch (error) {
      logger.warn('Query classification failed, using default:', error);
      return this.getDefaultClassification();
    }
  }

  /**
   * Perform query classification using LLM
   */
  private async performClassification(query: string): Promise<QueryClassification> {
    const prompt = `Classify the following query into one of these types:

1. FACTUAL: Questions asking for specific facts (who, what, when, where)
   Examples: "Who is the CEO?", "What is the capital?", "When was it founded?"

2. ANALYTICAL: Questions requiring reasoning or explanation (why, how)
   Examples: "Why did sales decline?", "How does this work?", "What caused X?"

3. COMPARATIVE: Questions comparing or contrasting things
   Examples: "Compare X and Y", "What's the difference between A and B?"

4. EXPLORATORY: Questions asking for detailed explanations or descriptions
   Examples: "Explain RAG systems", "Describe the process", "What are the benefits?"

5. PROCEDURAL: Questions asking for step-by-step instructions
   Examples: "How to install X?", "Steps to configure Y", "Guide to doing Z"

Query: "${query}"

Respond in JSON format:
{
  "type": "factual|analytical|comparative|exploratory|procedural",
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}`;

    try {
      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: 200,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const content = response.content[0].type === 'text' ? response.content[0].text : '';
      
      // Parse JSON response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse classification response');
      }

      const parsed = JSON.parse(jsonMatch[0]);
      const type = parsed.type as QueryType;
      const confidence = Math.max(0, Math.min(1, parsed.confidence));
      const reasoning = parsed.reasoning || '';

      // Determine optimal strategy based on query type
      const strategy = this.getOptimalStrategy(type);

      return {
        type,
        confidence,
        reasoning,
        suggestedTopK: this.getSuggestedTopK(type),
        suggestedStrategy: strategy,
      };
    } catch (error) {
      throw new RetrievalError(
        'Failed to classify query',
        { query },
        error as Error
      );
    }
  }

  /**
   * Get optimal retrieval strategy for query type
   */
  private getOptimalStrategy(type: QueryType): QueryClassification['suggestedStrategy'] {
    switch (type) {
      case 'factual':
        // Factual queries benefit from precise matching
        return {
          useHybridSearch: true,  // BM25 helps with exact term matching
          useQueryExpansion: false, // Don't expand - we want exact facts
          useHyDE: false,
          useContextualCompression: true, // Filter to just the facts
        };

      case 'analytical':
        // Analytical queries need comprehensive context
        return {
          useHybridSearch: true,
          useQueryExpansion: true,  // Expand to find related reasoning
          useHyDE: true,  // Generate hypothetical explanations
          useContextualCompression: false, // Keep full context for reasoning
        };

      case 'comparative':
        // Comparative queries need information about multiple entities
        return {
          useHybridSearch: true,
          useQueryExpansion: true,  // Find variations of both entities
          useHyDE: false,
          useContextualCompression: false, // Need full context for comparison
        };

      case 'exploratory':
        // Exploratory queries benefit from broad coverage
        return {
          useHybridSearch: true,
          useQueryExpansion: true,  // Expand to cover related concepts
          useHyDE: true,  // Generate hypothetical explanations
          useContextualCompression: false, // Keep comprehensive context
        };

      case 'procedural':
        // Procedural queries need step-by-step information
        return {
          useHybridSearch: true,
          useQueryExpansion: false, // Don't expand - we want specific steps
          useHyDE: false,
          useContextualCompression: true, // Filter to just the steps
        };

      default:
        return this.getDefaultClassification().suggestedStrategy;
    }
  }

  /**
   * Get suggested topK based on query type
   */
  private getSuggestedTopK(type: QueryType): number {
    switch (type) {
      case 'factual':
        return 3; // Factual queries need fewer, more precise results
      case 'analytical':
        return 7; // Analytical queries need more context
      case 'comparative':
        return 8; // Comparative queries need info about multiple entities
      case 'exploratory':
        return 10; // Exploratory queries benefit from broad coverage
      case 'procedural':
        return 5; // Procedural queries need clear steps
      default:
        return 5;
    }
  }

  /**
   * Get default classification when classifier is disabled
   */
  private getDefaultClassification(): QueryClassification {
    return {
      type: 'exploratory',
      confidence: 0.5,
      reasoning: 'Default classification (classifier disabled)',
      suggestedTopK: 5,
      suggestedStrategy: {
        useHybridSearch: true,
        useQueryExpansion: true,
        useHyDE: false,
        useContextualCompression: false,
      },
    };
  }

  /**
   * Enable or disable query classification
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Query classification ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if query classification is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Clear the classification cache
   */
  clearCache(): void {
    this.cache.clear();
    logger.info('Query classification cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; enabled: boolean } {
    return {
      size: this.cache.size,
      enabled: this.enabled,
    };
  }
}

