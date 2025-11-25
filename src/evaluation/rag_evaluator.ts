/**
 * RAG Evaluation Framework
 * Implements comprehensive metrics for evaluating RAG system quality
 * Based on RAGAS framework and industry best practices
 */

import Anthropic from '@anthropic-ai/sdk';
import type { SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { EvaluationError } from '../utils/errors.js';

/**
 * Evaluation result for a single query
 */
export interface EvaluationResult {
  // Core metrics (0-1 scale)
  contextRelevance: number;      // How relevant are retrieved chunks to the query?
  answerFaithfulness: number;    // Is the answer grounded in the sources?
  answerRelevance: number;       // Does the answer address the question?
  noiseRobustness: number;       // How well does it handle irrelevant content?
  
  // Detailed breakdown
  breakdown: {
    relevantChunks: number;      // Number of relevant chunks
    totalChunks: number;         // Total chunks retrieved
    supportedClaims: number;     // Claims supported by sources
    totalClaims: number;         // Total claims in answer
    queryTermsCovered: number;   // Query terms addressed
    totalQueryTerms: number;     // Total query terms
  };
  
  // Overall score (weighted average)
  overallScore: number;
  
  // Metadata
  evaluatedAt: Date;
  evaluationTimeMs: number;
}

/**
 * Configuration for evaluation
 */
export interface EvaluationConfig {
  // Weights for overall score calculation
  weights?: {
    contextRelevance: number;
    answerFaithfulness: number;
    answerRelevance: number;
    noiseRobustness: number;
  };
  
  // LLM configuration
  llm?: {
    model: string;
    maxTokens: number;
    temperature: number;
  };
}

/**
 * RAG Evaluator
 * Evaluates RAG system quality using multiple metrics
 */
export class RAGEvaluator {
  private anthropic: Anthropic;
  private config: Required<EvaluationConfig>;
  
  constructor(config: EvaluationConfig = {}) {
    this.anthropic = new Anthropic({
      apiKey: config.llm?.model?.includes('claude') ? process.env.ANTHROPIC_API_KEY : undefined,
    });
    
    // Default configuration
    this.config = {
      weights: config.weights || {
        contextRelevance: 0.3,
        answerFaithfulness: 0.4,
        answerRelevance: 0.2,
        noiseRobustness: 0.1,
      },
      llm: config.llm || {
        model: 'claude-3-5-sonnet-20241022',
        maxTokens: 2000,
        temperature: 0,
      },
    };
  }
  
  /**
   * Evaluate a RAG response
   */
  async evaluate(
    question: string,
    answer: string,
    retrievedChunks: SearchResult[],
    referenceAnswer?: string
  ): Promise<EvaluationResult> {
    const startTime = Date.now();
    
    try {
      logger.info(`Evaluating RAG response for question: "${question}"`);
      
      // Run all metrics in parallel for efficiency
      const [
        contextRelevance,
        answerFaithfulness,
        answerRelevance,
        noiseRobustness,
      ] = await Promise.all([
        this.evaluateContextRelevance(question, retrievedChunks),
        this.evaluateAnswerFaithfulness(answer, retrievedChunks),
        this.evaluateAnswerRelevance(question, answer, referenceAnswer),
        this.evaluateNoiseRobustness(retrievedChunks),
      ]);
      
      // Calculate overall score
      const overallScore = 
        contextRelevance.score * this.config.weights.contextRelevance +
        answerFaithfulness.score * this.config.weights.answerFaithfulness +
        answerRelevance.score * this.config.weights.answerRelevance +
        noiseRobustness.score * this.config.weights.noiseRobustness;
      
      const evaluationTimeMs = Date.now() - startTime;
      
      const result: EvaluationResult = {
        contextRelevance: contextRelevance.score,
        answerFaithfulness: answerFaithfulness.score,
        answerRelevance: answerRelevance.score,
        noiseRobustness: noiseRobustness.score,
        breakdown: {
          relevantChunks: contextRelevance.relevantChunks,
          totalChunks: retrievedChunks.length,
          supportedClaims: answerFaithfulness.supportedClaims,
          totalClaims: answerFaithfulness.totalClaims,
          queryTermsCovered: answerRelevance.termsCovered,
          totalQueryTerms: answerRelevance.totalTerms,
        },
        overallScore,
        evaluatedAt: new Date(),
        evaluationTimeMs,
      };
      
      logger.info(`Evaluation complete: overall score = ${overallScore.toFixed(3)} (${evaluationTimeMs}ms)`);
      
      return result;
    } catch (error) {
      logger.error('Evaluation failed:', error);
      throw new EvaluationError(
        'Failed to evaluate RAG response',
        { question, answerLength: answer.length, chunksCount: retrievedChunks.length },
        error as Error
      );
    }
  }
  
  /**
   * Evaluate context relevance
   * Measures how relevant the retrieved chunks are to the query
   */
  private async evaluateContextRelevance(
    question: string,
    retrievedChunks: SearchResult[]
  ): Promise<{ score: number; relevantChunks: number }> {
    if (retrievedChunks.length === 0) {
      return { score: 0, relevantChunks: 0 };
    }

    const prompt = `Evaluate the relevance of each retrieved context to the question.

Question: ${question}

Retrieved Contexts:
${retrievedChunks.map((chunk, i) => `[${i + 1}] ${chunk.chunk.text}`).join('\n\n')}

For each context, rate its relevance to the question on a scale of 0-2:
- 0: Not relevant at all
- 1: Partially relevant
- 2: Highly relevant

Respond with ONLY a JSON array of numbers, one for each context.
Example: [2, 1, 0, 2]`;

    const response = await this.anthropic.messages.create({
      model: this.config.llm.model,
      max_tokens: this.config.llm.maxTokens,
      temperature: this.config.llm.temperature,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type from LLM');
    }

    // Parse relevance scores
    const scores = JSON.parse(content.text.trim()) as number[];
    const relevantChunks = scores.filter(s => s >= 1).length;
    const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    const normalizedScore = avgScore / 2; // Normalize to 0-1

    return { score: normalizedScore, relevantChunks };
  }

  /**
   * Evaluate answer faithfulness
   * Measures if the answer is grounded in the retrieved sources
   */
  private async evaluateAnswerFaithfulness(
    answer: string,
    retrievedChunks: SearchResult[]
  ): Promise<{ score: number; supportedClaims: number; totalClaims: number }> {
    const contexts = retrievedChunks.map(c => c.chunk.text).join('\n\n');

    const prompt = `Evaluate if the answer is faithful to the provided contexts.

Answer: ${answer}

Contexts:
${contexts}

Tasks:
1. Extract all factual claims from the answer
2. For each claim, determine if it's supported by the contexts
3. Count supported vs unsupported claims

Respond with ONLY a JSON object:
{
  "claims": ["claim1", "claim2", ...],
  "supported": [true, false, ...]
}`;

    const response = await this.anthropic.messages.create({
      model: this.config.llm.model,
      max_tokens: this.config.llm.maxTokens,
      temperature: this.config.llm.temperature,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type from LLM');
    }

    const result = JSON.parse(content.text.trim()) as {
      claims: string[];
      supported: boolean[];
    };

    const totalClaims = result.claims.length;
    const supportedClaims = result.supported.filter(s => s).length;
    const score = totalClaims > 0 ? supportedClaims / totalClaims : 1;

    return { score, supportedClaims, totalClaims };
  }

  /**
   * Evaluate answer relevance
   * Measures if the answer addresses the question
   */
  private async evaluateAnswerRelevance(
    question: string,
    answer: string,
    referenceAnswer?: string
  ): Promise<{ score: number; termsCovered: number; totalTerms: number }> {
    const prompt = referenceAnswer
      ? `Evaluate if the answer addresses the question, comparing it to the reference answer.

Question: ${question}
Answer: ${answer}
Reference Answer: ${referenceAnswer}

Rate the answer's relevance on a scale of 0-1:
- 0: Completely irrelevant
- 0.5: Partially addresses the question
- 1: Fully addresses the question

Also identify key terms from the question and check if they're covered.

Respond with ONLY a JSON object:
{
  "relevanceScore": 0.8,
  "keyTerms": ["term1", "term2"],
  "termsCovered": ["term1"]
}`
      : `Evaluate if the answer addresses the question.

Question: ${question}
Answer: ${answer}

Rate the answer's relevance on a scale of 0-1:
- 0: Completely irrelevant
- 0.5: Partially addresses the question
- 1: Fully addresses the question

Also identify key terms from the question and check if they're covered.

Respond with ONLY a JSON object:
{
  "relevanceScore": 0.8,
  "keyTerms": ["term1", "term2"],
  "termsCovered": ["term1"]
}`;

    const response = await this.anthropic.messages.create({
      model: this.config.llm.model,
      max_tokens: this.config.llm.maxTokens,
      temperature: this.config.llm.temperature,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type from LLM');
    }

    const result = JSON.parse(content.text.trim()) as {
      relevanceScore: number;
      keyTerms: string[];
      termsCovered: string[];
    };

    return {
      score: result.relevanceScore,
      termsCovered: result.termsCovered.length,
      totalTerms: result.keyTerms.length,
    };
  }

  /**
   * Evaluate noise robustness
   * Measures how well the system handles irrelevant content
   */
  private async evaluateNoiseRobustness(
    retrievedChunks: SearchResult[]
  ): Promise<{ score: number }> {
    if (retrievedChunks.length === 0) {
      return { score: 1 };
    }

    // Calculate score diversity (higher diversity = better noise handling)
    const scores = retrievedChunks.map(c => c.score);
    const avgScore = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    const variance = scores.reduce((sum, s) => sum + Math.pow(s - avgScore, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    // Normalize: lower std dev = better (more consistent quality)
    // Assuming scores are 0-1, std dev will be 0-0.5
    const normalizedScore = 1 - Math.min(stdDev * 2, 1);

    return { score: normalizedScore };
  }
}

