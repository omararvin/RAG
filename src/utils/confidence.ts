/**
 * Confidence Scoring - Calculate confidence scores for RAG responses
 * Based on retrieval quality, source consistency, and answer characteristics
 */

import type { SearchResult, RAGResponse } from '../types/index.js';
import { logger } from './logger.js';

export interface ConfidenceScore {
  overall: number; // 0-1
  retrieval: number; // 0-1
  sourceConsistency: number; // 0-1
  answerQuality: number; // 0-1
  semanticAlignment: number; // 0-1 (NEW: query-answer alignment)
  level: 'very_high' | 'high' | 'medium' | 'low' | 'very_low';
  explanation: string;
  factors: {
    topScoreAverage: number;
    citationCoverage: number;
    sourceDiversity: number;
    answerLength: number;
    hasCitations: boolean;
    uncertaintyDetected: boolean;
  };
}

/**
 * Calculate confidence score for a RAG response
 */
export function calculateConfidence(
  response: RAGResponse,
  searchResults: SearchResult[],
  query?: string
): ConfidenceScore {
  // 1. Retrieval Quality Score (based on search result scores)
  const retrievalScore = calculateRetrievalScore(searchResults);

  // 2. Source Consistency Score (based on number and diversity of sources)
  const { score: consistencyScore, factors: consistencyFactors } = calculateSourceConsistency(response, searchResults);

  // 3. Answer Quality Score (based on answer characteristics)
  const { score: answerScore, factors: answerFactors } = calculateAnswerQuality(response);

  // 4. Semantic Alignment Score (query-answer relevance)
  const semanticScore = query ? calculateSemanticAlignment(query, response.answer) : 0.8;

  // Weighted average (retrieval is most important, semantic alignment second)
  const overall = retrievalScore * 0.4 + consistencyScore * 0.25 + answerScore * 0.2 + semanticScore * 0.15;

  // Determine confidence level
  const level = getConfidenceLevel(overall);

  // Generate explanation
  const explanation = generateExplanation(overall, retrievalScore, consistencyScore, answerScore, semanticScore);

  // Collect all factors for transparency
  const topScores = searchResults.slice(0, 3).map(r => r.score);
  const topScoreAverage = topScores.reduce((sum, score) => sum + score, 0) / (topScores.length || 1);

  logger.debug(`Confidence score: ${overall.toFixed(2)} (${level})`, {
    retrieval: retrievalScore.toFixed(2),
    consistency: consistencyScore.toFixed(2),
    answer: answerScore.toFixed(2),
    semantic: semanticScore.toFixed(2),
  });

  return {
    overall,
    retrieval: retrievalScore,
    sourceConsistency: consistencyScore,
    answerQuality: answerScore,
    semanticAlignment: semanticScore,
    level,
    explanation,
    factors: {
      topScoreAverage,
      citationCoverage: consistencyFactors.citationCoverage,
      sourceDiversity: consistencyFactors.diversityScore,
      answerLength: answerFactors.wordCount,
      hasCitations: answerFactors.hasCitations,
      uncertaintyDetected: answerFactors.uncertaintyDetected,
    },
  };
}

/**
 * Calculate retrieval quality score based on search result scores
 */
function calculateRetrievalScore(searchResults: SearchResult[]): number {
  if (searchResults.length === 0) {
    return 0;
  }

  // Average of top 3 scores (or all if less than 3)
  const topScores = searchResults.slice(0, 3).map(r => r.score);
  const avgScore = topScores.reduce((sum, score) => sum + score, 0) / topScores.length;

  // Normalize to 0-1 range (assuming scores are typically 0-1 from reranker)
  return Math.min(1, Math.max(0, avgScore));
}

/**
 * Calculate source consistency score
 */
function calculateSourceConsistency(
  response: RAGResponse,
  searchResults: SearchResult[]
): { score: number; factors: { citationCoverage: number; diversityScore: number } } {
  const citationCount = response.citations.length;
  const sourceCount = searchResults.length;

  if (sourceCount === 0) {
    return { score: 0, factors: { citationCoverage: 0, diversityScore: 0 } };
  }

  // Factors:
  // 1. Citation coverage (how many sources were cited)
  const citationCoverage = Math.min(1, citationCount / Math.min(sourceCount, 3));

  // 2. Source diversity (different source types)
  const sourceTypes = new Set(searchResults.map(r => r.chunk.metadata.sourceType));
  const diversityScore = Math.min(1, sourceTypes.size / 3); // Max 3 types (pdf, video, web)

  // 3. Multiple sources cited (better than single source)
  const multiSourceBonus = citationCount > 1 ? 0.2 : 0;

  const score = Math.min(1, citationCoverage * 0.5 + diversityScore * 0.3 + multiSourceBonus);

  return { score, factors: { citationCoverage, diversityScore } };
}

/**
 * Calculate answer quality score
 */
function calculateAnswerQuality(
  response: RAGResponse
): { score: number; factors: { wordCount: number; hasCitations: boolean; uncertaintyDetected: boolean } } {
  const answer = response.answer;

  // Factors:
  // 1. Answer length (not too short, not too long)
  const wordCount = answer.split(/\s+/).length;
  const lengthScore = wordCount >= 20 && wordCount <= 500 ? 1 : wordCount < 20 ? 0.5 : 0.8;

  // 2. Has citations (indicates grounding in sources)
  const hasCitations = response.citations.length > 0;
  const citationScore = hasCitations ? 1 : 0.3;

  // 3. Not a "don't know" response
  const uncertaintyDetected = answer.toLowerCase().includes("don't have enough information") ||
                               answer.toLowerCase().includes("could not find") ||
                               answer.toLowerCase().includes("i don't know");
  const certaintyScore = !uncertaintyDetected ? 1 : 0.2;

  const score = (lengthScore + citationScore + certaintyScore) / 3;

  return { score, factors: { wordCount, hasCitations, uncertaintyDetected } };
}

/**
 * Determine confidence level from overall score
 */
function getConfidenceLevel(score: number): ConfidenceScore['level'] {
  if (score >= 0.8) return 'very_high';
  if (score >= 0.6) return 'high';
  if (score >= 0.4) return 'medium';
  if (score >= 0.2) return 'low';
  return 'very_low';
}

/**
 * Calculate semantic alignment between query and answer
 */
function calculateSemanticAlignment(query: string, answer: string): number {
  // Simple heuristic-based alignment (can be enhanced with embeddings)
  const queryWords = new Set(query.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  const answerWords = new Set(answer.toLowerCase().split(/\s+/).filter(w => w.length > 3));

  if (queryWords.size === 0) return 0.8; // Default if query is too short

  // Calculate word overlap
  let overlap = 0;
  for (const word of queryWords) {
    if (answerWords.has(word)) {
      overlap++;
    }
  }

  const overlapRatio = overlap / queryWords.size;

  // Bonus for question words being addressed
  const questionWords = ['what', 'why', 'how', 'when', 'where', 'who'];
  const hasQuestionWord = questionWords.some(qw => query.toLowerCase().includes(qw));
  const questionBonus = hasQuestionWord ? 0.1 : 0;

  return Math.min(1, overlapRatio + questionBonus);
}

/**
 * Generate human-readable explanation
 */
function generateExplanation(
  overall: number,
  retrieval: number,
  consistency: number,
  answer: number,
  semantic: number
): string {
  const parts: string[] = [];

  if (retrieval >= 0.7) {
    parts.push('high-quality retrieval results');
  } else if (retrieval >= 0.4) {
    parts.push('moderate retrieval quality');
  } else {
    parts.push('low retrieval quality');
  }

  if (consistency >= 0.6) {
    parts.push('good source consistency');
  } else if (consistency >= 0.3) {
    parts.push('moderate source consistency');
  } else {
    parts.push('limited source consistency');
  }

  if (answer >= 0.7) {
    parts.push('well-formed answer');
  }

  if (semantic >= 0.7) {
    parts.push('strong query-answer alignment');
  } else if (semantic >= 0.4) {
    parts.push('moderate query-answer alignment');
  }

  return `Confidence based on ${parts.join(', ')}.`;
}

