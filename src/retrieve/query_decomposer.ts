/**
 * Query Decomposer - Breaks complex queries into simpler sub-queries
 * Improves accuracy on multi-part questions by retrieving for each part separately
 */

import Anthropic from '@anthropic-ai/sdk';
import type { SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { RetrievalError } from '../utils/errors.js';

export interface QueryDecomposition {
  original: string;
  subQueries: string[];
  strategy: 'sequential' | 'parallel';
  needsDecomposition: boolean;
}

export interface QueryDecomposerOptions {
  enabled?: boolean;
  maxSubQueries?: number;
  minComplexity?: number; // 1-10 scale
}

export class QueryDecomposer {
  private anthropic: Anthropic;
  private enabled: boolean;
  private maxSubQueries: number;
  private minComplexity: number;

  constructor(options: QueryDecomposerOptions = {}) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });

    this.enabled = options.enabled ?? false;
    this.maxSubQueries = options.maxSubQueries ?? 4;
    this.minComplexity = options.minComplexity ?? 5;

    logger.info('QueryDecomposer initialized', {
      enabled: this.enabled,
      maxSubQueries: this.maxSubQueries,
      minComplexity: this.minComplexity,
    });
  }

  /**
   * Enable or disable query decomposition
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`Query decomposition ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Decompose a complex query into sub-queries
   */
  async decompose(query: string): Promise<QueryDecomposition> {
    if (!this.enabled) {
      return {
        original: query,
        subQueries: [query],
        strategy: 'parallel',
        needsDecomposition: false,
      };
    }

    try {
      logger.debug(`Decomposing query: "${query}"`);

      const response = await this.anthropic.messages.create({
        model: config.anthropic.model,
        max_tokens: 500,
        temperature: 0.3,
        messages: [
          {
            role: 'user',
            content: this.buildDecompositionPrompt(query),
          },
        ],
      });

      const content = response.content[0];
      if (content.type !== 'text') {
        throw new RetrievalError('Unexpected response type from LLM');
      }

      return this.parseDecomposition(query, content.text);
    } catch (error) {
      logger.error('Error decomposing query:', error);
      // Fallback to original query
      return {
        original: query,
        subQueries: [query],
        strategy: 'parallel',
        needsDecomposition: false,
      };
    }
  }

  /**
   * Merge results from multiple sub-queries
   */
  mergeResults(subQueryResults: SearchResult[][]): SearchResult[] {
    // Deduplicate by chunk ID
    const seen = new Set<string>();
    const merged: SearchResult[] = [];

    for (const results of subQueryResults) {
      for (const result of results) {
        if (!seen.has(result.chunk.id)) {
          seen.add(result.chunk.id);
          merged.push(result);
        }
      }
    }

    // Sort by score (descending)
    merged.sort((a, b) => b.score - a.score);

    logger.debug(`Merged ${subQueryResults.length} sub-query result sets into ${merged.length} unique results`);
    return merged;
  }

  /**
   * Build prompt for query decomposition
   */
  private buildDecompositionPrompt(query: string): string {
    return `Analyze this query and determine if it should be broken down into simpler sub-queries.

Query: "${query}"

Instructions:
1. Assess query complexity (1-10 scale, where 10 is most complex)
2. If complexity >= ${this.minComplexity}, break it into ${this.maxSubQueries} or fewer sub-queries
3. Each sub-query should be self-contained and answerable independently
4. Determine if sub-queries should be answered sequentially or in parallel

Respond with ONLY a JSON object in this exact format:
{
  "complexity": 7,
  "needsDecomposition": true,
  "subQueries": ["sub-query 1", "sub-query 2", ...],
  "strategy": "parallel"
}

If the query is simple (complexity < ${this.minComplexity}), respond with:
{
  "complexity": 3,
  "needsDecomposition": false,
  "subQueries": ["${query}"],
  "strategy": "parallel"
}`;
  }

  /**
   * Parse LLM response into decomposition
   */
  private parseDecomposition(original: string, response: string): QueryDecomposition {
    try {
      // Extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        original,
        subQueries: parsed.subQueries || [original],
        strategy: parsed.strategy || 'parallel',
        needsDecomposition: parsed.needsDecomposition ?? false,
      };
    } catch (error) {
      logger.error('Error parsing decomposition response:', error);
      return {
        original,
        subQueries: [original],
        strategy: 'parallel',
        needsDecomposition: false,
      };
    }
  }
}

