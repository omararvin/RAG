/**
 * HyDE (Hypothetical Document Embeddings)
 * Generates hypothetical answers to queries and uses them for retrieval
 * This improves retrieval for complex queries where query and answer use different terminology
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { retryWithBackoff } from '../utils/helpers.js';
import { GenerationError } from '../utils/errors.js';

export interface HyDEResult {
  original: string;
  hypotheticalAnswer: string;
  combined: string;
}

export class HyDE {
  private anthropic: Anthropic;
  private model: string;
  private enabled: boolean;

  constructor(enabled: boolean = false) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = config.anthropic.model;
    this.enabled = enabled;
  }

  /**
   * Generate a hypothetical answer for a query
   * The hypothetical answer is then used for embedding and retrieval
   */
  async generateHypotheticalAnswer(query: string): Promise<HyDEResult> {
    if (!this.enabled) {
      return {
        original: query,
        hypotheticalAnswer: '',
        combined: query,
      };
    }

    try {
      logger.debug(`Generating hypothetical answer for: "${query}"`);

      const hypotheticalAnswer = await retryWithBackoff(
        () => this.generateAnswer(query),
        2,
        1000
      );

      // Combine query and hypothetical answer for embedding
      const combined = `${query}\n\n${hypotheticalAnswer}`;

      logger.debug(`Generated hypothetical answer (${hypotheticalAnswer.length} chars)`);

      return {
        original: query,
        hypotheticalAnswer,
        combined,
      };
    } catch (error) {
      logger.warn('HyDE generation failed, using original query:', error);
      return {
        original: query,
        hypotheticalAnswer: '',
        combined: query,
      };
    }
  }

  /**
   * Generate a hypothetical answer using Claude
   */
  private async generateAnswer(query: string): Promise<string> {
    const prompt = `Given the following question, write a detailed, factual answer as if you were answering from a knowledge base. The answer should be comprehensive and use terminology that would likely appear in relevant documents.

Question: ${query}

Write a hypothetical answer (2-3 paragraphs):`;

    try {
      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: 500,
        temperature: 0.3,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const content = response.content[0].type === 'text' ? response.content[0].text : '';
      return content.trim();
    } catch (error) {
      throw new GenerationError(
        'Failed to generate hypothetical answer',
        { query },
        error as Error
      );
    }
  }

  /**
   * Enable or disable HyDE
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    logger.info(`HyDE ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if HyDE is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }
}

