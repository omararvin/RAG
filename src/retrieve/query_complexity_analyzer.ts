/**
 * Query Complexity Analyzer
 * Analyzes query complexity based on multiple factors to enable adaptive retrieval
 */

import { logger } from '../utils/logger.js';

/**
 * Complexity factors that contribute to overall query complexity
 */
export interface ComplexityFactors {
  wordCount: number;
  hasComparison: boolean;
  hasMultipleEntities: boolean;
  requiresReasoning: boolean;
  hasTemporalAspect: boolean;
  hasNegation: boolean;
  hasConditional: boolean;
  questionDepth: number; // 0-3, based on question words
}

/**
 * Query complexity category
 */
export type ComplexityCategory = 'simple' | 'moderate' | 'complex' | 'very_complex';

/**
 * Query complexity analysis result
 */
export interface QueryComplexity {
  score: number; // 0-1, higher = more complex
  factors: ComplexityFactors;
  category: ComplexityCategory;
  reasoning: string;
}

/**
 * Configuration options for complexity analysis
 */
export interface ComplexityAnalyzerOptions {
  wordCountWeight?: number;
  comparisonWeight?: number;
  entityWeight?: number;
  reasoningWeight?: number;
  temporalWeight?: number;
  negationWeight?: number;
  conditionalWeight?: number;
  depthWeight?: number;
}

const DEFAULT_OPTIONS: Required<ComplexityAnalyzerOptions> = {
  wordCountWeight: 0.10,
  comparisonWeight: 0.20,
  entityWeight: 0.15,
  reasoningWeight: 0.25,
  temporalWeight: 0.10,
  negationWeight: 0.08,
  conditionalWeight: 0.10,
  depthWeight: 0.02,
};

/**
 * Analyzes query complexity to enable adaptive retrieval strategies
 */
export class QueryComplexityAnalyzer {
  private options: Required<ComplexityAnalyzerOptions>;

  // Patterns for detecting various complexity factors
  private readonly comparisonPatterns = [
    /\b(vs|versus|compared? to|difference between|better than|worse than)\b/i,
    /\b(more|less|greater|smaller|higher|lower) than\b/i,
    /\b(advantages?|disadvantages?|pros?|cons?)\b/i,
    /\bcompare\b/i,
  ];

  private readonly reasoningPatterns = [
    /\b(why|how|explain|describe|analyze|evaluate)\b/i,
    /\b(cause|reason|impact|effect|consequence)\b/i,
    /\b(relationship|correlation|connection)\b/i,
  ];

  private readonly temporalPatterns = [
    /\b(when|timeline|history|historical|evolution)\b/i,
    /\b(before|after|during|since|until)\b/i,
    /\b(past|present|future|recent|latest)\b/i,
    /\b(\d{4}|year|month|day|century|decade)\b/i,
  ];

  private readonly negationPatterns = [
    /\b(not|no|never|neither|nor|without)\b/i,
    /\b(don't|doesn't|didn't|won't|can't|shouldn't)\b/i,
  ];

  private readonly conditionalPatterns = [
    /\b(if|unless|provided|assuming|suppose)\b/i,
    /\b(would|could|should|might|may)\b/i,
  ];

  private readonly questionWords = [
    'what', 'when', 'where', 'who', 'whom', 'whose',
    'why', 'how', 'which', 'whether',
  ];

  constructor(options: ComplexityAnalyzerOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    logger.info('QueryComplexityAnalyzer initialized', this.options);
  }

  /**
   * Analyze query complexity
   */
  async analyze(query: string): Promise<QueryComplexity> {
    const factors = this.extractFactors(query);
    const score = this.calculateScore(factors);
    const category = this.categorize(score);
    const reasoning = this.generateReasoning(factors, score, category);

    logger.debug('Query complexity analyzed', {
      query: query.substring(0, 100),
      score,
      category,
      factors,
    });

    return {
      score,
      factors,
      category,
      reasoning,
    };
  }

  /**
   * Extract complexity factors from query
   */
  private extractFactors(query: string): ComplexityFactors {
    const words = query.trim().split(/\s+/);
    const lowerQuery = query.toLowerCase();

    return {
      wordCount: words.length,
      hasComparison: this.comparisonPatterns.some(p => p.test(query)),
      hasMultipleEntities: this.detectMultipleEntities(query),
      requiresReasoning: this.reasoningPatterns.some(p => p.test(query)),
      hasTemporalAspect: this.temporalPatterns.some(p => p.test(query)),
      hasNegation: this.negationPatterns.some(p => p.test(query)),
      hasConditional: this.conditionalPatterns.some(p => p.test(query)),
      questionDepth: this.calculateQuestionDepth(lowerQuery),
    };
  }

  /**
   * Detect if query mentions multiple entities (simple heuristic)
   */
  private detectMultipleEntities(query: string): boolean {
    // Look for conjunctions and multiple proper nouns
    const hasConjunction = /\b(and|or|both|either)\b/i.test(query);
    const properNouns = query.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g) || [];
    const hasMultipleProperNouns = properNouns.length >= 2;

    // Look for lists (comma-separated items)
    const hasCommaList = query.split(',').length >= 3;

    return hasConjunction || hasMultipleProperNouns || hasCommaList;
  }

  /**
   * Calculate question depth (0-3)
   * Higher depth = more complex question structure
   */
  private calculateQuestionDepth(lowerQuery: string): number {
    let depth = 0;

    // Count question words
    const questionWordCount = this.questionWords.filter(word =>
      lowerQuery.includes(word)
    ).length;

    if (questionWordCount >= 3) depth = 3;
    else if (questionWordCount === 2) depth = 2;
    else if (questionWordCount === 1) depth = 1;

    return depth;
  }

  /**
   * Calculate overall complexity score (0-1)
   */
  private calculateScore(factors: ComplexityFactors): number {
    let score = 0;

    // Word count contribution (normalized to 0-1)
    // 1-5 words = 0, 6-10 = 0.25, 11-15 = 0.5, 16-20 = 0.75, 20+ = 1
    const wordScore = Math.min(1, Math.max(0, (factors.wordCount - 5) / 15));
    score += wordScore * this.options.wordCountWeight;

    // Boolean factors
    score += (factors.hasComparison ? 1 : 0) * this.options.comparisonWeight;
    score += (factors.hasMultipleEntities ? 1 : 0) * this.options.entityWeight;
    score += (factors.requiresReasoning ? 1 : 0) * this.options.reasoningWeight;
    score += (factors.hasTemporalAspect ? 1 : 0) * this.options.temporalWeight;
    score += (factors.hasNegation ? 1 : 0) * this.options.negationWeight;
    score += (factors.hasConditional ? 1 : 0) * this.options.conditionalWeight;

    // Question depth contribution (0-3 normalized to 0-1)
    score += (factors.questionDepth / 3) * this.options.depthWeight;

    // Ensure score is in [0, 1]
    return Math.min(1, Math.max(0, score));
  }

  /**
   * Categorize complexity score
   */
  private categorize(score: number): ComplexityCategory {
    if (score < 0.25) return 'simple';
    if (score < 0.55) return 'moderate';
    if (score < 0.75) return 'complex';
    return 'very_complex';
  }

  /**
   * Generate human-readable reasoning for the complexity assessment
   */
  private generateReasoning(
    factors: ComplexityFactors,
    score: number,
    category: ComplexityCategory
  ): string {
    const reasons: string[] = [];

    if (factors.wordCount > 15) {
      reasons.push(`long query (${factors.wordCount} words)`);
    }
    if (factors.hasComparison) {
      reasons.push('requires comparison');
    }
    if (factors.hasMultipleEntities) {
      reasons.push('mentions multiple entities');
    }
    if (factors.requiresReasoning) {
      reasons.push('requires reasoning/explanation');
    }
    if (factors.hasTemporalAspect) {
      reasons.push('has temporal aspect');
    }
    if (factors.hasNegation) {
      reasons.push('contains negation');
    }
    if (factors.hasConditional) {
      reasons.push('has conditional logic');
    }
    if (factors.questionDepth >= 2) {
      reasons.push('complex question structure');
    }

    if (reasons.length === 0) {
      return `Simple query (score: ${score.toFixed(2)})`;
    }

    return `${category} query (score: ${score.toFixed(2)}): ${reasons.join(', ')}`;
  }
}

