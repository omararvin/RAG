/**
 * Web Search Provider - Provides web search fallback for CRAG
 * Part of Corrective RAG (CRAG) implementation
 */

import axios from 'axios';
import type { SearchResult, Chunk } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { RetrievalError } from '../utils/errors.js';
import { retryWithBackoff } from '../utils/helpers.js';

export interface WebSearchOptions {
  maxResults?: number; // default: 3
  includeContent?: boolean; // default: true
  returnFormat?: 'markdown' | 'text' | 'html'; // default: 'markdown'
  noCache?: boolean; // default: false
}

export interface JinaSearchResult {
  title: string;
  description: string;
  url: string;
  content: string;
  usage: {
    tokens: number;
  };
}

export interface JinaSearchResponse {
  code: number;
  status: number;
  data: JinaSearchResult[];
}

export class WebSearchProvider {
  private apiKey: string;
  private baseUrl: string = 'https://s.jina.ai/';

  constructor() {
    this.apiKey = config.jina.apiKey;
    logger.info('WebSearchProvider initialized');
  }

  /**
   * Search the web for relevant information
   */
  async search(
    query: string,
    options: WebSearchOptions = {}
  ): Promise<SearchResult[]> {
    try {
      logger.info(`Performing web search for: "${query}"`);

      const maxResults = options.maxResults ?? 3;
      const includeContent = options.includeContent ?? true;
      const returnFormat = options.returnFormat ?? 'markdown';
      const noCache = options.noCache ?? false;

      // Call Jina AI Search API
      const response = await retryWithBackoff(
        () => this.callSearchAPI(query, maxResults, returnFormat, noCache),
        3,
        1000
      );

      // Convert to SearchResult format
      const searchResults = this.convertToSearchResults(
        response.data,
        includeContent
      );

      logger.info(`Web search returned ${searchResults.length} results`);

      return searchResults;
    } catch (error) {
      logger.error('Web search failed:', error);
      throw new RetrievalError(
        'Failed to perform web search',
        { query, options },
        error as Error
      );
    }
  }

  /**
   * Call Jina AI Search API
   */
  private async callSearchAPI(
    query: string,
    maxResults: number,
    returnFormat: string,
    noCache: boolean
  ): Promise<JinaSearchResponse> {
    const response = await axios.post<JinaSearchResponse>(
      this.baseUrl,
      {
        q: query,
        num: maxResults,
      },
      {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Return-Format': returnFormat,
          'X-No-Cache': noCache ? 'true' : 'false',
        },
        timeout: 30000,
      }
    );

    if (response.data.code !== 200) {
      throw new Error(`Jina Search API error: ${response.data.status}`);
    }

    return response.data;
  }

  /**
   * Convert Jina search results to SearchResult format
   */
  private convertToSearchResults(
    jinaResults: JinaSearchResult[],
    includeContent: boolean
  ): SearchResult[] {
    return jinaResults.map((result, index) => {
      // Extract domain from URL
      const domain = new URL(result.url).hostname;

      // Create a chunk from the web result
      const chunk: Chunk = {
        id: `web-${Date.now()}-${index}`,
        text: includeContent ? result.content : result.description,
        metadata: {
          sourceType: 'web',
          sourceId: result.url,
          title: result.title,
          url: result.url,
          domain,
          chunkIndex: index,
          totalChunks: jinaResults.length,
          createdAt: new Date(),
        },
      };

      // Return as SearchResult with a default score
      // Note: Web search results don't have relevance scores from Jina
      // We assign decreasing scores based on position (1.0, 0.9, 0.8, ...)
      return {
        chunk,
        score: 1.0 - (index * 0.1),
      };
    });
  }

  /**
   * Get content from a specific URL
   */
  async getUrlContent(url: string): Promise<string> {
    try {
      logger.debug(`Fetching content from URL: ${url}`);

      const response = await axios.get<string>(
        `https://r.jina.ai/${url}`,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'X-Return-Format': 'markdown',
          },
          timeout: 30000,
        }
      );

      return response.data;
    } catch (error) {
      logger.error(`Failed to fetch URL content: ${url}`, error);
      throw new RetrievalError(
        'Failed to fetch URL content',
        { url },
        error as Error
      );
    }
  }
}

