/**
 * PDF Processor - Extracts text from PDFs and creates semantic chunks
 * Uses pdf-parse for text extraction with metadata preservation
 */

import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';
import type { Chunk, PDFMetadata, IngestionResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { generateChunkId, estimateTokenCount } from '../utils/helpers.js';

export class PDFProcessor {
  private chunkSize: number;
  private chunkOverlap: number;

  constructor() {
    this.chunkSize = config.chunking.pdf.chunkSize;
    this.chunkOverlap = config.chunking.pdf.overlap;
  }

  /**
   * Process a PDF file and extract chunks
   */
  async process(filePath: string): Promise<IngestionResult> {
    try {
      logger.info(`Processing PDF: ${filePath}`);

      // Read PDF file
      const dataBuffer = await fs.readFile(filePath);
      
      // Parse PDF
      const pdfData = await pdfParse(dataBuffer);
      
      // Extract metadata
      const metadata = {
        title: pdfData.info?.Title || path.basename(filePath, '.pdf'),
        author: pdfData.info?.Author,
        numPages: pdfData.numpages,
      };

      logger.info(`PDF parsed: ${metadata.title} (${metadata.numPages} pages)`);

      // Extract text and create chunks
      const chunks = await this.createChunks(
        pdfData.text,
        filePath,
        metadata.title,
        metadata.author,
        metadata.numPages
      );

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
   * Create semantic chunks from PDF text
   */
  private async createChunks(
    text: string,
    filePath: string,
    title: string,
    author: string | undefined,
    totalPages: number
  ): Promise<Chunk[]> {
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

