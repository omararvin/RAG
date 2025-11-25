/**
 * Retrieval Strategy Selector
 *
 * Selects optimal retrieval strategy based on query complexity.
 * Part of the Adaptive Retrieval system.
 */

import { logger } from '../utils/logger.js';
import type { QueryComplexity } from './query_complexity_analyzer.js';

/**
 * Adaptive retrieval strategy configuration
 */
export interface AdaptiveRetrievalStrategy {
  /** Number of chunks to retrieve */
  topK: number;

  /** Whether to use multi-query retrieval */
  useMultiQuery: boolean;

  /** Whether to use graph traversal for multi-hop questions */
  useGraphTraversal: boolean;

  /** Whether to use recursive retrieval */
  useRecursiveRetrieval: boolean;

  /** Weight for diversity in MMR (0-1) */
  diversityWeight: number;

  /** Whether to use query expansion */
  useQueryExpansion: boolean;

  /** Whether to use HyDE (Hypothetical Document Embeddings) */
  useHyDE: boolean;

  /** Reasoning for the selected strategy */
  reasoning: string;
}

/**
 * Configuration options for strategy selection
 */
export interface StrategySelectionOptions {
  /** Minimum topK value */
  minTopK?: number;

  /** Maximum topK value */
  maxTopK?: number;

  /** Enable multi-query for complex queries */
  enableMultiQuery?: boolean;

  /** Enable graph traversal (requires graph implementation) */
  enableGraphTraversal?: boolean;

  /** Enable recursive retrieval */
  enableRecursiveRetrieval?: boolean;

  /** Enable query expansion */
  enableQueryExpansion?: boolean;

  /** Enable HyDE */
  enableHyDE?: boolean;
}

const DEFAULT_OPTIONS: Required<StrategySelectionOptions> = {
  minTopK: 3,
  maxTopK: 15,
  enableMultiQuery: true,
  enableGraphTraversal: false, // Not yet implemented
  enableRecursiveRetrieval: true,
  enableQueryExpansion: true,
  enableHyDE: true,
};

/**
 * Selects optimal retrieval strategy based on query complexity
 */
export class RetrievalStrategySelector {
  private readonly options: Required<StrategySelectionOptions>;

  constructor(options: StrategySelectionOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };

    logger.info('RetrievalStrategySelector initialized', this.options);
  }

  /**
   * Select retrieval strategy based on query complexity
   */
  async selectStrategy(complexity: QueryComplexity): Promise<AdaptiveRetrievalStrategy> {
    const { score, category, factors } = complexity;

    // Base strategy on complexity category
    let strategy: AdaptiveRetrievalStrategy;

    switch (category) {
      case 'simple':
        strategy = this.getSimpleStrategy(score, factors);
        break;
      case 'moderate':
        strategy = this.getModerateStrategy(score, factors);
        break;
      case 'complex':
        strategy = this.getComplexStrategy(score, factors);
        break;
      case 'very_complex':
        strategy = this.getVeryComplexStrategy(score, factors);
        break;
      default:
        strategy = this.getSimpleStrategy(score, factors);
    }

    logger.info('Selected retrieval strategy', {
      complexity: category,
      score,
      strategy: {
        topK: strategy.topK,
        useMultiQuery: strategy.useMultiQuery,
        useRecursiveRetrieval: strategy.useRecursiveRetrieval,
        diversityWeight: strategy.diversityWeight,
      },
    });

    return strategy;
  }

  /**
   * Strategy for simple queries (score < 0.25)
   * - Low topK (3-5)
   * - No advanced features
   * - Low diversity weight
   */
  private getSimpleStrategy(score: number, factors: any): AdaptiveRetrievalStrategy {
    const topK = Math.max(this.options.minTopK, Math.min(5, this.options.maxTopK));

    return {
      topK,
      useMultiQuery: false,
      useGraphTraversal: false,
      useRecursiveRetrieval: false,
      diversityWeight: 0.3,
      useQueryExpansion: false,
      useHyDE: false,
      reasoning: `Simple query (score: ${score.toFixed(2)}). Using basic retrieval with topK=${topK}.`,
    };
  }

  /**
   * Strategy for moderate queries (score 0.25-0.55)
   * - Medium topK (5-8)
   * - Optional query expansion
   * - Medium diversity weight
   */
  private getModerateStrategy(score: number, factors: any): AdaptiveRetrievalStrategy {
    const topK = Math.max(5, Math.min(8, this.options.maxTopK));

    return {
      topK,
      useMultiQuery: false,
      useGraphTraversal: false,
      useRecursiveRetrieval: false,
      diversityWeight: 0.5,
      useQueryExpansion: this.options.enableQueryExpansion && factors.requiresReasoning,
      useHyDE: false,
      reasoning: `Moderate query (score: ${score.toFixed(2)}). Using standard retrieval with topK=${topK}${
        factors.requiresReasoning ? ' and query expansion' : ''
      }.`,
    };
  }

  /**
   * Strategy for complex queries (score 0.55-0.75)
   * - High topK (8-12)
   * - Multi-query retrieval
   * - Recursive retrieval
   * - High diversity weight
   */
  private getComplexStrategy(score: number, factors: any): AdaptiveRetrievalStrategy {
    const topK = Math.max(8, Math.min(12, this.options.maxTopK));

    const features: string[] = [];
    if (this.options.enableMultiQuery) features.push('multi-query');
    if (this.options.enableRecursiveRetrieval) features.push('recursive retrieval');
    if (this.options.enableQueryExpansion) features.push('query expansion');

    return {
      topK,
      useMultiQuery: this.options.enableMultiQuery,
      useGraphTraversal: false,
      useRecursiveRetrieval: this.options.enableRecursiveRetrieval,
      diversityWeight: 0.7,
      useQueryExpansion: this.options.enableQueryExpansion,
      useHyDE: this.options.enableHyDE && factors.requiresReasoning,
      reasoning: `Complex query (score: ${score.toFixed(2)}). Using advanced retrieval with topK=${topK}${
        features.length > 0 ? ` and ${features.join(', ')}` : ''
      }.`,
    };
  }

  /**
   * Strategy for very complex queries (score >= 0.75)
   * - Maximum topK (12-15)
   * - All advanced features enabled
   * - Maximum diversity weight
   */
  private getVeryComplexStrategy(score: number, factors: any): AdaptiveRetrievalStrategy {
    const topK = Math.max(12, Math.min(15, this.options.maxTopK));

    const features: string[] = [];
    if (this.options.enableMultiQuery) features.push('multi-query');
    if (this.options.enableRecursiveRetrieval) features.push('recursive retrieval');
    if (this.options.enableQueryExpansion) features.push('query expansion');
    if (this.options.enableHyDE) features.push('HyDE');
    if (this.options.enableGraphTraversal) features.push('graph traversal');

    return {
      topK,
      useMultiQuery: this.options.enableMultiQuery,
      useGraphTraversal: this.options.enableGraphTraversal,
      useRecursiveRetrieval: this.options.enableRecursiveRetrieval,
      diversityWeight: 0.8,
      useQueryExpansion: this.options.enableQueryExpansion,
      useHyDE: this.options.enableHyDE,
      reasoning: `Very complex query (score: ${score.toFixed(2)}). Using maximum retrieval power with topK=${topK}${
        features.length > 0 ? ` and ${features.join(', ')}` : ''
      }.`,
    };
  }
}
