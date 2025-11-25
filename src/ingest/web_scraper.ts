/**
 * Web Scraper - Extracts content from web URLs
 * Uses Jina AI Reader API for conversion to markdown
 * Supports parent-child chunking for improved context quality
 */

import axios from 'axios';
import * as cheerio from 'cheerio';
import type { Chunk, WebMetadata, IngestionResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { generateChunkId, extractDomain, isValidUrl, estimateTokenCount } from '../utils/helpers.js';
import { ParentChildChunker, type ParentChildChunkerOptions } from './parent_child_chunker.js';

interface JinaReaderResponse {
  code: number;
  status: number;
  data: {
    title: string;
    description?: string;
    url: string;
    content: string;
    publishedTime?: string;
    author?: string;
  };
}

export interface WebScraperOptions {
  useParentChildChunking?: boolean;
  parentChildOptions?: ParentChildChunkerOptions;
}

export class WebScraper {
  private chunkSize: number;
  private jinaApiKey: string;
  private useParentChildChunking: boolean;
  private parentChildChunker: ParentChildChunker;

  constructor(options: WebScraperOptions = {}) {
    this.chunkSize = config.chunking.web.chunkSize;
    this.jinaApiKey = config.jina.apiKey;
    this.useParentChildChunking = options.useParentChildChunking || false;

    this.parentChildChunker = new ParentChildChunker(options.parentChildOptions || {
      mode: 'paragraph',
      parentChunkSize: 1024,
      childChunkSize: 256,
      respectSentences: true,
      respectParagraphs: true,
    });

    if (this.useParentChildChunking) {
      logger.info('Web Scraper initialized with parent-child chunking enabled');
    }
  }

  /**
   * Process a web URL and extract chunks
   */
  async process(url: string): Promise<IngestionResult> {
    try {
      logger.info(`Processing URL: ${url}`);

      // Validate URL
      if (!isValidUrl(url)) {
        throw new Error(`Invalid URL: ${url}`);
      }

      // Fetch content using Jina Reader API
      const content = await this.fetchContent(url);
      
      logger.info(`Content fetched: ${content.title}`);

      // Create chunks from content
      const chunks = await this.createChunks(
        content.content,
        url,
        content.title,
        content.author,
        content.publishedTime ? new Date(content.publishedTime) : undefined
      );

      logger.info(`Created ${chunks.length} chunks from URL`);

      return {
        success: true,
        sourceId: url,
        sourceType: 'web',
        chunksCreated: chunks.length,
      };
    } catch (error) {
      logger.error(`Error processing URL ${url}:`, error);
      return {
        success: false,
        sourceId: url,
        sourceType: 'web',
        chunksCreated: 0,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Fetch content from URL using Jina Reader API
   */
  private async fetchContent(url: string): Promise<JinaReaderResponse['data']> {
    try {
      // Use Jina Reader API
      const response = await axios.get<string>(`https://r.jina.ai/${url}`, {
        headers: {
          'Authorization': `Bearer ${this.jinaApiKey}`,
          'X-Return-Format': 'markdown',
        },
        timeout: 30000,
      });

      // Parse the markdown response
      // Jina Reader returns markdown directly, so we need to extract metadata
      const markdown = response.data;
      
      // Extract title (first # heading)
      const titleMatch = markdown.match(/^#\s+(.+)$/m);
      const title = titleMatch ? titleMatch[1] : extractDomain(url);

      return {
        title,
        url,
        content: markdown,
      };
    } catch (error) {
      logger.warn(`Jina Reader failed for ${url}, falling back to direct fetch`);
      return await this.fetchContentFallback(url);
    }
  }

  /**
   * Fallback content fetching using direct HTTP request
   */
  private async fetchContentFallback(url: string): Promise<JinaReaderResponse['data']> {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RAG-Bot/1.0)',
      },
      timeout: 30000,
    });

    const $ = cheerio.load(response.data);

    // Extract title
    const title = $('title').text() || $('h1').first().text() || extractDomain(url);

    // Extract main content (remove scripts, styles, nav, footer)
    $('script, style, nav, footer, header, aside').remove();
    
    // Get text from main content area
    const mainContent = $('main, article, .content, #content, body').first();
    const content = mainContent.text().replace(/\s+/g, ' ').trim();

    // Extract metadata
    const author = $('meta[name="author"]').attr('content') || 
                   $('meta[property="article:author"]').attr('content');
    
    const publishedTime = $('meta[property="article:published_time"]').attr('content') ||
                          $('meta[name="publish-date"]').attr('content');

    return {
      title,
      url,
      content,
      author,
      publishedTime,
    };
  }

  /**
   * Create chunks from web content (supports parent-child or traditional chunking)
   */
  private async createChunks(
    content: string,
    url: string,
    title: string,
    author: string | undefined,
    publishDate: Date | undefined
  ): Promise<Chunk[]> {
    // Use parent-child chunking if enabled
    if (this.useParentChildChunking) {
      return this.createParentChildChunks(content, url, title, author, publishDate);
    }

    // Traditional paragraph-based chunking
    const chunks: Chunk[] = [];

    // Split content into paragraphs
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim().length > 0);

    let currentChunk = '';
    let currentTokens = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
      const paragraphTokens = estimateTokenCount(paragraph);

      // If adding this paragraph would exceed chunk size, save current chunk
      if (currentTokens + paragraphTokens > this.chunkSize && currentChunk.length > 0) {
        chunks.push(this.createChunk(
          currentChunk.trim(),
          url,
          title,
          author,
          publishDate,
          chunkIndex,
          chunks.length
        ));

        currentChunk = paragraph;
        currentTokens = paragraphTokens;
        chunkIndex++;
      } else {
        // Add paragraph to current chunk
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
        currentTokens += paragraphTokens;
      }
    }

    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push(this.createChunk(
        currentChunk.trim(),
        url,
        title,
        author,
        publishDate,
        chunkIndex,
        chunks.length
      ));
    }

    return chunks;
  }

  /**
   * Create parent-child chunks using ParentChildChunker
   */
  private async createParentChildChunks(
    content: string,
    url: string,
    title: string,
    author: string | undefined,
    publishDate: Date | undefined
  ): Promise<Chunk[]> {
    logger.debug('Using parent-child chunking for web content');

    const baseMetadata: WebMetadata = {
      sourceType: 'web',
      sourceId: url,
      title,
      url,
      domain: extractDomain(url),
      author,
      publishDate,
      chunkIndex: 0,
      totalChunks: 0,
      createdAt: new Date(),
    };

    const { parents, children } = await this.parentChildChunker.createHierarchy(content, baseMetadata);

    // Convert parent and child chunks to regular Chunk format
    const allChunks: Chunk[] = [];

    // Add parent chunks
    for (const parent of parents) {
      allChunks.push({
        id: parent.id,
        text: parent.text,
        metadata: parent.metadata,
        childChunkIds: parent.childChunkIds,
      });
    }

    // Add child chunks
    for (const child of children) {
      allChunks.push({
        id: child.id,
        text: child.text,
        metadata: child.metadata,
        parentChunkId: child.parentChunkId,
      });
    }

    logger.info(`Created ${parents.length} parent chunks and ${children.length} child chunks`);
    return allChunks;
  }

  /**
   * Create a chunk object with metadata
   */
  private createChunk(
    text: string,
    url: string,
    title: string,
    author: string | undefined,
    publishDate: Date | undefined,
    chunkIndex: number,
    totalChunks: number
  ): Chunk {
    const metadata: WebMetadata = {
      sourceType: 'web',
      sourceId: url,
      title,
      url,
      author,
      publishDate,
      domain: extractDomain(url),
      chunkIndex,
      totalChunks,
      createdAt: new Date(),
    };

    return {
      id: generateChunkId(url, chunkIndex),
      text,
      metadata,
    };
  }
}
