/**
 * Query Expander - Generates alternative query phrasings for better retrieval
 * Uses Claude to expand queries with synonyms, related terms, and alternative phrasings
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { GenerationError } from '../utils/errors.js';

export interface ExpandedQuery {
  original: string;
  expansions: string[];
  combined: string;
}

export class QueryExpander {
  private anthropic: Anthropic;
  private model: string;
  private enabled: boolean;

  constructor(enabled: boolean = true) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = config.anthropic.model;
    this.enabled = enabled;
  }

  /**
   * Expand a query with alternative phrasings
   */
  async expand(query: string, maxExpansions: number = 3): Promise<ExpandedQuery> {
    if (!this.enabled) {
      return {
        original: query,
        expansions: [],
        combined: query,
      };
    }

    try {
      logger.debug(`Expanding query: "${query}"`);

      const expansions = await retryWithBackoff(
        () => this.generateExpansions(query, maxExpansions),
        2,
        1000
      );

      const combined = [query, ...expansions].join(' ');

      logger.debug(`Generated ${expansions.length} query expansions`);

      return {
        original: query,
        expansions,
        combined,
      };
    } catch (error) {
      logger.warn('Query expansion failed, using original query:', error);
      return {
        original: query,
        expansions: [],
        combined: query,
      };
    }
  }

  /**
   * Generate query expansions using Claude
   */
  private async generateExpansions(query: string, maxExpansions: number): Promise<string[]> {
    const prompt = `Given the search query: "${query}"

Generate ${maxExpansions} alternative phrasings or related queries that would help find relevant information. Focus on:
1. Synonyms and related terms
2. Different ways to phrase the same question
3. Related concepts that might appear in relevant documents

Return ONLY the alternative queries, one per line, without numbering or explanation.`;

    try {
      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: 300,
        temperature: 0.3,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const content = response.content[0].type === 'text' ? response.content[0].text : '';
      
      // Parse expansions (one per line)
      const expansions = content
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0 && line !== query)
        .slice(0, maxExpansions);

      return expansions;
    } catch (error) {
      throw new GenerationError(
        'Failed to generate query expansions',
        { query, maxExpansions },
        error as Error
      );
    }
  }

  /**
   * Enable or disable query expansion
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Query expansion ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if query expansion is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }
}

