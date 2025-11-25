/**
 * PDF Processor - Extracts text from PDFs and creates semantic chunks
 * Uses pdf-parse for text extraction with metadata preservation
 * Supports parent-child chunking for improved context quality
 */

import fs from 'fs/promises';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import type { Chunk, PDFMetadata, IngestionResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { generateChunkId, estimateTokenCount } from '../utils/helpers.js';
import { SemanticChunker } from '../utils/semantic_chunker.js';
import { ParentChildChunker, type ParentChildChunkerOptions } from './parent_child_chunker.js';

export interface PDFProcessorOptions {
  useSemanticChunking?: boolean;
  useParentChildChunking?: boolean;
  parentChildOptions?: ParentChildChunkerOptions;
}

export class PDFProcessor {
  private chunkSize: number;
  private chunkOverlap: number;
  private useSemanticChunking: boolean;
  private useParentChildChunking: boolean;
  private semanticChunker: SemanticChunker;
  private parentChildChunker: ParentChildChunker;

  constructor(options: PDFProcessorOptions = {}) {
    this.chunkSize = config.chunking.pdf.chunkSize;
    this.chunkOverlap = config.chunking.pdf.overlap;
    this.useSemanticChunking = options.useSemanticChunking || false;
    this.useParentChildChunking = options.useParentChildChunking || false;

    this.semanticChunker = new SemanticChunker({
      maxChunkSize: this.chunkSize,
      chunkOverlap: this.chunkOverlap,
      respectSentences: true,
      respectParagraphs: true,
    });

    this.parentChildChunker = new ParentChildChunker(options.parentChildOptions || {
      mode: 'paragraph',
      parentChunkSize: 1024,
      childChunkSize: 256,
      respectSentences: true,
      respectParagraphs: true,
    });

    if (this.useParentChildChunking) {
      logger.info('PDF Processor initialized with parent-child chunking enabled');
    }
  }

  /**
   * Process a PDF file and extract chunks
   */
  async process(filePath: string): Promise<IngestionResult> {
    try {
      logger.info(`Processing PDF: ${filePath}`);

      // Read PDF file
      const dataBuffer = await fs.readFile(filePath);

      // Parse PDF using new API
      const parser = new PDFParse({ data: dataBuffer });

      // Get text and metadata
      const [textResult, infoResult] = await Promise.all([
        parser.getText(),
        parser.getInfo()
      ]);

      // Extract metadata
      const metadata = {
        title: infoResult.info?.Title || path.basename(filePath, '.pdf'),
        author: infoResult.info?.Author,
        numPages: textResult.pages.length,
      };

      logger.info(`PDF parsed: ${metadata.title} (${metadata.numPages} pages)`);

      // Extract text and create chunks
      const chunks = await this.createChunks(
        textResult.text,
        filePath,
        metadata.title,
        metadata.author,
        metadata.numPages
      );

      // Clean up
      await parser.destroy();

      logger.info(`Created ${chunks.length} chunks from PDF`);

      return {
        success: true,
        sourceId: filePath,
        sourceType: 'pdf',
        chunksCreated: chunks.length,
      };
    } catch (error) {
      logger.error(`Error processing PDF ${filePath}:`, error);
      return {
        success: false,
        sourceId: filePath,
        sourceType: 'pdf',
        chunksCreated: 0,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Create chunks from PDF text (supports parent-child, semantic, or traditional chunking)
   */
  private async createChunks(
    text: string,
    filePath: string,
    title: string,
    author: string | undefined,
    totalPages: number
  ): Promise<Chunk[]> {
    // Use parent-child chunking if enabled
    if (this.useParentChildChunking) {
      return this.createParentChildChunks(text, filePath, title, author, totalPages);
    }

    // Use semantic chunking if enabled
    if (this.useSemanticChunking) {
      return this.createSemanticChunks(text, filePath, title, author, totalPages);
    }

    // Otherwise use traditional paragraph-based chunking
    const chunks: Chunk[] = [];

    // Split text into paragraphs
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0);

    let currentChunk = '';
    let currentTokens = 0;
    let chunkIndex = 0;
    let currentPage = 1; // Approximate page tracking

    for (const paragraph of paragraphs) {
      const paragraphTokens = estimateTokenCount(paragraph);

      // If adding this paragraph would exceed chunk size, save current chunk
      if (currentTokens + paragraphTokens > this.chunkSize && currentChunk.length > 0) {
        chunks.push(this.createChunk(
          currentChunk.trim(),
          filePath,
          title,
          author,
          currentPage,
          totalPages,
          chunkIndex
        ));

        // Start new chunk with overlap
        const overlapText = this.getOverlapText(currentChunk, this.chunkOverlap);
        currentChunk = overlapText + '\n\n' + paragraph;
        currentTokens = estimateTokenCount(currentChunk);
        chunkIndex++;
      } else {
        // Add paragraph to current chunk
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
        currentTokens += paragraphTokens;
      }

      // Approximate page tracking (rough estimate)
      if (paragraph.includes('\f') || currentTokens > 500) {
        currentPage++;
      }
    }

    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push(this.createChunk(
        currentChunk.trim(),
        filePath,
        title,
        author,
        currentPage,
        totalPages,
        chunkIndex
      ));
    }

    return chunks;
  }

  /**
   * Create parent-child chunks using ParentChildChunker
   */
  private async createParentChildChunks(
    text: string,
    filePath: string,
    title: string,
    author: string | undefined,
    totalPages: number
  ): Promise<Chunk[]> {
    logger.debug('Using parent-child chunking for PDF');

    const baseMetadata: PDFMetadata = {
      sourceType: 'pdf',
      sourceId: filePath,
      title,
      author,
      pageNumber: 1,
      filePath,
      chunkIndex: 0,
      totalChunks: 0,
      createdAt: new Date(),
    };

    const { parents, children } = await this.parentChildChunker.createHierarchy(text, baseMetadata);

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
   * Create semantic chunks using SemanticChunker
   */
  private createSemanticChunks(
    text: string,
    filePath: string,
    title: string,
    author: string | undefined,
    totalPages: number
  ): Chunk[] {
    logger.debug('Using semantic chunking for PDF');

    const semanticChunks = this.semanticChunker.chunk(text);
    const chunks: Chunk[] = [];

    for (let i = 0; i < semanticChunks.length; i++) {
      const semanticChunk = semanticChunks[i];
      const currentPage = Math.ceil((i + 1) / (semanticChunks.length / totalPages));

      chunks.push(this.createChunk(
        semanticChunk.text,
        filePath,
        title,
        author,
        currentPage,
        totalPages,
        i
      ));
    }

    logger.info(`Created ${chunks.length} semantic chunks`);
    return chunks;
  }

  /**
   * Create a chunk object with metadata
   */
  private createChunk(
    text: string,
    filePath: string,
    title: string,
    author: string | undefined,
    pageNumber: number,
    totalPages: number,
    chunkIndex: number
  ): Chunk {
    const metadata: PDFMetadata = {
      sourceType: 'pdf',
      sourceId: filePath,
      title,
      author,
      pageNumber,
      filePath,
      chunkIndex,
      totalChunks: 0, // Will be updated after all chunks are created
      createdAt: new Date(),
    };

    return {
      id: generateChunkId(filePath, chunkIndex),
      text,
      metadata,
    };
  }

  /**
   * Get overlap text from the end of a chunk
   */
  private getOverlapText(text: string, overlapTokens: number): string {
    const words = text.split(/\s+/);
    const overlapWords = Math.floor(overlapTokens / 0.75); // Approximate words from tokens
    return words.slice(-overlapWords).join(' ');
  }
}

