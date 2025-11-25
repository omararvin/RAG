/**
 * BM25 (Best Match 25) - Keyword-based ranking algorithm
 * Implements the Okapi BM25 algorithm for text retrieval
 */

import { logger } from '../utils/logger.js';

interface BM25Document {
  id: string;
  text: string;
  tokens: string[];
}

interface BM25Score {
  id: string;
  score: number;
}

export class BM25 {
  private documents: BM25Document[] = [];
  private avgDocLength: number = 0;
  private docFrequencies: Map<string, number> = new Map();
  private k1: number;
  private b: number;

  /**
   * Initialize BM25 with parameters
   * @param k1 - Term frequency saturation parameter (default: 1.5)
   * @param b - Length normalization parameter (default: 0.75)
   */
  constructor(k1: number = 1.5, b: number = 0.75) {
    this.k1 = k1;
    this.b = b;
  }

  /**
   * Tokenize text into words
   */
  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Remove punctuation
      .split(/\s+/)
      .filter(token => token.length > 2); // Remove short tokens
  }

  /**
   * Add documents to the index
   */
  addDocuments(documents: Array<{ id: string; text: string }>): void {
    logger.debug(`Adding ${documents.length} documents to BM25 index`);

    this.documents = documents.map(doc => ({
      id: doc.id,
      text: doc.text,
      tokens: this.tokenize(doc.text),
    }));

    // Calculate average document length
    const totalLength = this.documents.reduce((sum, doc) => sum + doc.tokens.length, 0);
    this.avgDocLength = totalLength / this.documents.length;

    // Calculate document frequencies
    this.docFrequencies.clear();
    for (const doc of this.documents) {
      const uniqueTokens = new Set(doc.tokens);
      for (const token of uniqueTokens) {
        this.docFrequencies.set(token, (this.docFrequencies.get(token) || 0) + 1);
      }
    }

    logger.debug(`BM25 index built: ${this.documents.length} docs, avg length: ${this.avgDocLength.toFixed(2)}`);
  }

  /**
   * Calculate IDF (Inverse Document Frequency) for a term
   */
  private calculateIDF(term: string): number {
    const docFreq = this.docFrequencies.get(term) || 0;
    const N = this.documents.length;
    
    // IDF formula: log((N - df + 0.5) / (df + 0.5) + 1)
    return Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
  }

  /**
   * Calculate BM25 score for a document given a query
   */
  private calculateScore(queryTokens: string[], doc: BM25Document): number {
    let score = 0;

    // Count term frequencies in document
    const termFreqs = new Map<string, number>();
    for (const token of doc.tokens) {
      termFreqs.set(token, (termFreqs.get(token) || 0) + 1);
    }

    // Calculate score for each query term
    for (const term of queryTokens) {
      const tf = termFreqs.get(term) || 0;
      if (tf === 0) continue;

      const idf = this.calculateIDF(term);
      const docLength = doc.tokens.length;

      // BM25 formula
      const numerator = tf * (this.k1 + 1);
      const denominator = tf + this.k1 * (1 - this.b + this.b * (docLength / this.avgDocLength));
      
      score += idf * (numerator / denominator);
    }

    return score;
  }

  /**
   * Search documents using BM25 scoring
   * @param query - Search query
   * @param topK - Number of top results to return
   * @returns Array of document IDs with scores, sorted by relevance
   */
  search(query: string, topK: number = 10): BM25Score[] {
    if (this.documents.length === 0) {
      logger.warn('BM25 index is empty');
      return [];
    }

    const queryTokens = this.tokenize(query);
    if (queryTokens.length === 0) {
      logger.warn('Query produced no tokens');
      return [];
    }

    logger.debug(`BM25 search for query: "${query}" (${queryTokens.length} tokens)`);

    // Calculate scores for all documents
    const scores: BM25Score[] = this.documents.map(doc => ({
      id: doc.id,
      score: this.calculateScore(queryTokens, doc),
    }));

    // Sort by score (descending) and return top K
    scores.sort((a, b) => b.score - a.score);
    const results = scores.slice(0, topK).filter(s => s.score > 0);

    logger.debug(`BM25 returned ${results.length} results`);
    return results;
  }

  /**
   * Clear the index
   */
  clear(): void {
    this.documents = [];
    this.docFrequencies.clear();
    this.avgDocLength = 0;
  }

  /**
   * Get index statistics
   */
  getStats(): { documentCount: number; avgDocLength: number; vocabularySize: number } {
    return {
      documentCount: this.documents.length,
      avgDocLength: this.avgDocLength,
      vocabularySize: this.docFrequencies.size,
    };
  }
}

