/**
 * Retrieval Evaluator - Assesses quality of retrieved documents for CRAG
 * Part of Corrective RAG (CRAG) implementation
 */

import Anthropic from '@anthropic-ai/sdk';
import type { SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { RetrievalError } from '../utils/errors.js';

export type RetrievalQuality = 'correct' | 'incorrect' | 'ambiguous';

export interface RetrievalEvaluation {
  quality: RetrievalQuality;
  confidence: number; // 0-1
  reasoning: string;
  documentScores: DocumentScore[];
  needsWebSearch: boolean;
}

export interface DocumentScore {
  documentId: string;
  relevanceScore: number; // 0-1
  hasKeyEntities: boolean;
  coverageScore: number; // 0-1
  reasoning: string;
}

export interface RetrievalEvaluatorOptions {
  qualityThreshold?: number; // 0-1, default: 0.7
  ambiguousRange?: [number, number]; // default: [0.4, 0.7]
  model?: string; // default: claude-3-5-sonnet-20241022
}

export class RetrievalEvaluator {
  private client: Anthropic;
  private qualityThreshold: number;
  private ambiguousRange: [number, number];
  private model: string;

  constructor(options: RetrievalEvaluatorOptions = {}) {
    this.client = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.qualityThreshold = options.qualityThreshold ?? 0.7;
    this.ambiguousRange = options.ambiguousRange ?? [0.4, 0.7];
    this.model = options.model ?? 'claude-3-5-sonnet-20241022';

    logger.info('RetrievalEvaluator initialized', {
      qualityThreshold: this.qualityThreshold,
      ambiguousRange: this.ambiguousRange,
    });
  }

  /**
   * Evaluate quality of retrieved documents
   */
  async evaluateRetrieval(
    query: string,
    documents: SearchResult[]
  ): Promise<RetrievalEvaluation> {
    try {
      logger.debug(`Evaluating retrieval quality for query: "${query}"`);

      if (documents.length === 0) {
        return {
          quality: 'incorrect',
          confidence: 1.0,
          reasoning: 'No documents retrieved',
          documentScores: [],
          needsWebSearch: true,
        };
      }

      // Score each document
      const documentScores = await this.scoreDocuments(query, documents);

      // Calculate overall quality
      const avgScore = documentScores.reduce((sum, doc) => sum + doc.relevanceScore, 0) / documentScores.length;
      const maxScore = Math.max(...documentScores.map(doc => doc.relevanceScore));

      // Determine quality based on scores
      let quality: RetrievalQuality;
      let confidence: number;
      let reasoning: string;

      if (maxScore >= this.qualityThreshold) {
        quality = 'correct';
        confidence = maxScore;
        reasoning = `High quality retrieval: max score ${maxScore.toFixed(2)} >= threshold ${this.qualityThreshold}`;
      } else if (maxScore < this.ambiguousRange[0]) {
        quality = 'incorrect';
        confidence = 1 - maxScore;
        reasoning = `Low quality retrieval: max score ${maxScore.toFixed(2)} < ${this.ambiguousRange[0]}`;
      } else {
        quality = 'ambiguous';
        confidence = 0.5;
        reasoning = `Ambiguous retrieval: max score ${maxScore.toFixed(2)} in range [${this.ambiguousRange[0]}, ${this.ambiguousRange[1]}]`;
      }

      const needsWebSearch = quality === 'incorrect';

      logger.info(`Retrieval evaluation complete: ${quality} (confidence: ${confidence.toFixed(2)})`);

      return {
        quality,
        confidence,
        reasoning,
        documentScores,
        needsWebSearch,
      };
    } catch (error) {
      logger.error('Error evaluating retrieval:', error);
      throw new RetrievalError(
        'Failed to evaluate retrieval quality',
        { query, documentCount: documents.length },
        error as Error
      );
    }
  }

  /**
   * Score individual documents for relevance
   */
  async scoreDocuments(
    query: string,
    documents: SearchResult[]
  ): Promise<DocumentScore[]> {
    try {
      const scores: DocumentScore[] = [];

      for (const doc of documents) {
        const score = await this.scoreDocument(query, doc);
        scores.push(score);
      }

      return scores;
    } catch (error) {
      logger.error('Error scoring documents:', error);
      throw new RetrievalError(
        'Failed to score documents',
        { query, documentCount: documents.length },
        error as Error
      );
    }
  }

  /**
   * Score a single document
   */
  private async scoreDocument(
    query: string,
    document: SearchResult
  ): Promise<DocumentScore> {
    try {
      const prompt = this.buildScoringPrompt(query, document);

      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 500,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const content = response.content[0];
      if (content.type !== 'text') {
        throw new Error('Unexpected response type from Claude');
      }

      // Parse the response
      const result = this.parseScoreResponse(content.text);

      return {
        documentId: document.chunk.id,
        relevanceScore: result.relevanceScore,
        hasKeyEntities: result.hasKeyEntities,
        coverageScore: result.coverageScore,
        reasoning: result.reasoning,
      };
    } catch (error) {
      logger.error('Error scoring document:', error);
      // Return low score on error
      return {
        documentId: document.chunk.id,
        relevanceScore: 0.0,
        hasKeyEntities: false,
        coverageScore: 0.0,
        reasoning: 'Error during scoring',
      };
    }
  }

  /**
   * Build prompt for document scoring
   */
  private buildScoringPrompt(query: string, document: SearchResult): string {
    return `You are evaluating the relevance of a retrieved document to a query.

Query: "${query}"

Document:
${document.chunk.text}

Evaluate the document on the following criteria:
1. Relevance Score (0-1): How relevant is the document to answering the query?
2. Has Key Entities (true/false): Does the document contain key entities mentioned in the query?
3. Coverage Score (0-1): How well does the document cover the aspects of the query?

Provide your evaluation in the following JSON format:
{
  "relevanceScore": <number between 0 and 1>,
  "hasKeyEntities": <true or false>,
  "coverageScore": <number between 0 and 1>,
  "reasoning": "<brief explanation>"
}`;
  }

  /**
   * Parse scoring response from Claude
   */
  private parseScoreResponse(response: string): {
    relevanceScore: number;
    hasKeyEntities: boolean;
    coverageScore: number;
    reasoning: string;
  } {
    try {
      // Extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        relevanceScore: Math.max(0, Math.min(1, parsed.relevanceScore || 0)),
        hasKeyEntities: parsed.hasKeyEntities || false,
        coverageScore: Math.max(0, Math.min(1, parsed.coverageScore || 0)),
        reasoning: parsed.reasoning || 'No reasoning provided',
      };
    } catch (error) {
      logger.warn('Failed to parse score response, using defaults');
      return {
        relevanceScore: 0.5,
        hasKeyEntities: false,
        coverageScore: 0.5,
        reasoning: 'Failed to parse response',
      };
    }
  }

  /**
   * Determine if web search is needed based on evaluation
   */
  needsWebSearch(evaluation: RetrievalEvaluation): boolean {
    return evaluation.needsWebSearch;
  }
}

