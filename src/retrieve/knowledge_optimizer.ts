/**
 * Knowledge Optimizer - Optimizes retrieved knowledge through strip decomposition and filtering
 * Part of Corrective RAG (CRAG) implementation - Phase 3
 */

import Anthropic from '@anthropic-ai/sdk';
import type { SearchResult, Chunk } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { RetrievalError } from '../utils/errors.js';
import { retryWithBackoff } from '../utils/helpers.js';

export interface KnowledgeStrip {
  id: string;
  content: string;
  relevanceScore: number;
  sourceChunkId: string;
  metadata?: {
    isKeyFact?: boolean;
    entities?: string[];
    topic?: string;
  };
}

export interface OptimizationOptions {
  minRelevanceScore?: number; // default: 0.5
  maxStrips?: number; // default: 10
  preserveContext?: boolean; // default: true
  model?: string; // default: claude-3-5-sonnet-20241022
}

export interface OptimizationResult {
  optimizedResults: SearchResult[];
  stripsRemoved: number;
  stripsKept: number;
  compressionRatio: number; // 0-1, how much content was removed
}

export class KnowledgeOptimizer {
  private client: Anthropic;
  private model: string;

  constructor(options: OptimizationOptions = {}) {
    this.client = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = options.model ?? 'claude-3-5-sonnet-20241022';

    logger.info('KnowledgeOptimizer initialized', {
      model: this.model,
    });
  }

  /**
   * Optimize retrieved knowledge by decomposing and filtering
   */
  async optimize(
    searchResults: SearchResult[],
    query: string,
    options: OptimizationOptions = {}
  ): Promise<OptimizationResult> {
    try {
      logger.info(`Optimizing ${searchResults.length} search results for query: "${query}"`);

      const minRelevanceScore = options.minRelevanceScore ?? 0.5;
      const maxStrips = options.maxStrips ?? 10;
      const preserveContext = options.preserveContext ?? true;

      // Step 1: Decompose chunks into knowledge strips
      const allStrips: KnowledgeStrip[] = [];
      for (const result of searchResults) {
        const strips = await this.decomposeToStrips(result.chunk, query);
        allStrips.push(...strips);
      }

      logger.debug(`Decomposed into ${allStrips.length} knowledge strips`);

      // Step 2: Filter strips by relevance
      const filteredStrips = this.filterStrips(allStrips, {
        minRelevanceScore,
        maxStrips,
      });

      logger.debug(`Filtered to ${filteredStrips.length} relevant strips`);

      // Step 3: Reconstruct optimized chunks
      const optimizedResults = this.reconstructChunks(
        filteredStrips,
        searchResults,
        preserveContext
      );

      const stripsRemoved = allStrips.length - filteredStrips.length;
      const stripsKept = filteredStrips.length;
      const compressionRatio = stripsRemoved / allStrips.length;

      logger.info(`Optimization complete: kept ${stripsKept}/${allStrips.length} strips (${(compressionRatio * 100).toFixed(1)}% compression)`);

      return {
        optimizedResults,
        stripsRemoved,
        stripsKept,
        compressionRatio,
      };
    } catch (error) {
      logger.error('Error optimizing knowledge:', error);
      throw new RetrievalError(
        'Failed to optimize knowledge',
        { query, resultCount: searchResults.length },
        error as Error
      );
    }
  }

  /**
   * Decompose a chunk into atomic knowledge strips
   */
  async decomposeToStrips(
    chunk: Chunk,
    query: string
  ): Promise<KnowledgeStrip[]> {
    try {
      const prompt = this.buildDecompositionPrompt(chunk.text, query);

      const response = await retryWithBackoff(
        async () => {
          return await this.client.messages.create({
            model: this.model,
            max_tokens: 2000,
            temperature: 0,
            messages: [
              {
                role: 'user',
                content: prompt,
              },
            ],
          });
        },
        2,
        1000
      );

      const content = response.content[0];
      if (content.type !== 'text') {
        throw new Error('Unexpected response type from Claude');
      }

      // Parse the response to extract strips
      const strips = this.parseStripsResponse(content.text, chunk.id);

      return strips;
    } catch (error) {
      logger.warn(`Failed to decompose chunk ${chunk.id}, using original:`, error);
      // Fallback: treat entire chunk as single strip
      return [
        {
          id: `${chunk.id}-strip-0`,
          content: chunk.text,
          relevanceScore: 0.5,
          sourceChunkId: chunk.id,
        },
      ];
    }
  }

  /**
   * Build prompt for knowledge strip decomposition
   */
  private buildDecompositionPrompt(text: string, query: string): string {
    return `You are decomposing a document into atomic knowledge strips for query-focused retrieval.

Query: "${query}"

Document:
${text}

Decompose this document into atomic knowledge strips. Each strip should:
1. Contain a single, self-contained fact or piece of information
2. Be relevant to answering the query
3. Include enough context to be understood independently
4. Be scored for relevance to the query (0-1)

Provide your decomposition in the following JSON format:
{
  "strips": [
    {
      "content": "<atomic knowledge unit>",
      "relevanceScore": <number between 0 and 1>,
      "isKeyFact": <true if critical for answering query>,
      "entities": ["<entity1>", "<entity2>"],
      "topic": "<main topic of this strip>"
    }
  ]
}

Focus on extracting information that directly helps answer the query. Omit irrelevant details.`;
  }

  /**
   * Parse strips from LLM response
   */
  private parseStripsResponse(response: string, sourceChunkId: string): KnowledgeStrip[] {
    try {
      // Extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);
      const strips = parsed.strips || [];

      return strips.map((strip: any, index: number) => ({
        id: `${sourceChunkId}-strip-${index}`,
        content: strip.content || '',
        relevanceScore: Math.max(0, Math.min(1, strip.relevanceScore || 0.5)),
        sourceChunkId,
        metadata: {
          isKeyFact: strip.isKeyFact || false,
          entities: strip.entities || [],
          topic: strip.topic || '',
        },
      }));
    } catch (error) {
      logger.warn('Failed to parse strips response, using fallback');
      return [];
    }
  }

  /**
   * Filter strips by relevance score
   */
  filterStrips(
    strips: KnowledgeStrip[],
    options: {
      minRelevanceScore?: number;
      maxStrips?: number;
    } = {}
  ): KnowledgeStrip[] {
    const minScore = options.minRelevanceScore ?? 0.5;
    const maxStrips = options.maxStrips ?? 10;

    // Filter by minimum relevance score
    let filtered = strips.filter(strip => strip.relevanceScore >= minScore);

    // Sort by relevance score (descending)
    filtered.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Limit to max strips
    if (filtered.length > maxStrips) {
      filtered = filtered.slice(0, maxStrips);
    }

    return filtered;
  }

  /**
   * Reconstruct optimized chunks from filtered strips
   */
  private reconstructChunks(
    strips: KnowledgeStrip[],
    originalResults: SearchResult[],
    preserveContext: boolean
  ): SearchResult[] {
    // Group strips by source chunk
    const stripsByChunk = new Map<string, KnowledgeStrip[]>();
    for (const strip of strips) {
      const existing = stripsByChunk.get(strip.sourceChunkId) || [];
      existing.push(strip);
      stripsByChunk.set(strip.sourceChunkId, existing);
    }

    // Reconstruct chunks
    const optimizedResults: SearchResult[] = [];

    for (const [chunkId, chunkStrips] of stripsByChunk.entries()) {
      // Find original result
      const originalResult = originalResults.find(r => r.chunk.id === chunkId);
      if (!originalResult) continue;

      // Combine strip contents
      const optimizedText = chunkStrips
        .map(strip => strip.content)
        .join('\n\n');

      // Calculate average relevance score
      const avgScore = chunkStrips.reduce((sum, s) => sum + s.relevanceScore, 0) / chunkStrips.length;

      // Create optimized chunk
      const optimizedChunk: Chunk = {
        ...originalResult.chunk,
        text: optimizedText,
        metadata: {
          ...originalResult.chunk.metadata,
          // Add optimization metadata as custom fields
          optimizationApplied: true,
          originalTextLength: originalResult.chunk.text.length,
          optimizedTextLength: optimizedText.length,
          knowledgeStripsCount: chunkStrips.length,
        } as any, // Type assertion needed for custom metadata fields
      };

      optimizedResults.push({
        chunk: optimizedChunk,
        score: avgScore,
      });
    }

    // Sort by score (descending)
    optimizedResults.sort((a, b) => b.score - a.score);

    return optimizedResults;
  }

  /**
   * Get statistics about optimization
   */
  getOptimizationStats(result: OptimizationResult): {
    compressionRatio: string;
    stripsRemoved: number;
    stripsKept: number;
    efficiency: string;
  } {
    return {
      compressionRatio: `${(result.compressionRatio * 100).toFixed(1)}%`,
      stripsRemoved: result.stripsRemoved,
      stripsKept: result.stripsKept,
      efficiency: result.compressionRatio > 0.3 ? 'High' : result.compressionRatio > 0.1 ? 'Medium' : 'Low',
    };
  }
}

