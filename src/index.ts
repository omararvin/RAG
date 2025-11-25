/**
 * Main RAG System Orchestrator
 * Coordinates ingestion, embedding, retrieval, and generation
 */

import { PDFProcessor, type PDFProcessorOptions } from './ingest/pdf_processor.js';
import { VideoProcessor, type VideoProcessorOptions } from './ingest/video_processor.js';
import { WebScraper, type WebScraperOptions } from './ingest/web_scraper.js';
import { Embedder } from './embed/embedder.js';
import { VectorStore } from './embed/vector_store.js';
import { Retriever } from './retrieve/retriever.js';
import { Generator } from './generate/generator.js';
import type { SourceType, IngestionResult, RAGResponse, RetrievalOptions, GenerationOptions } from './types/index.js';
import { logger } from './utils/logger.js';
import { calculateConfidence } from './utils/confidence.js';

export interface MultiModalRAGOptions {
  pdfProcessor?: PDFProcessorOptions;
  videoProcessor?: VideoProcessorOptions;
  webScraper?: WebScraperOptions;
}

export class MultiModalRAG {
  private pdfProcessor: PDFProcessor;
  private videoProcessor: VideoProcessor;
  private webScraper: WebScraper;
  private embedder: Embedder;
  private vectorStore: VectorStore;
  private retriever: Retriever;
  private generator: Generator;
  private initialized: boolean = false;

  constructor(options: MultiModalRAGOptions = {}) {
    this.pdfProcessor = new PDFProcessor(options.pdfProcessor);
    this.videoProcessor = new VideoProcessor(options.videoProcessor);
    this.webScraper = new WebScraper(options.webScraper);
    this.embedder = new Embedder();
    this.vectorStore = new VectorStore();
    this.retriever = new Retriever(this.vectorStore, this.embedder);
    this.generator = new Generator();
  }

  /**
   * Initialize the RAG system
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      logger.info('RAG system already initialized');
      return;
    }

    logger.info('Initializing RAG system...');
    await this.vectorStore.initialize();
    this.initialized = true;
    logger.info('RAG system initialized successfully');
  }

  /**
   * Ingest a resource (PDF, video, or web URL)
   */
  async ingest(resourcePath: string, resourceType: SourceType): Promise<IngestionResult> {
    await this.ensureInitialized();

    logger.info(`Ingesting ${resourceType}: ${resourcePath}`);

    // Step 1: Process resource based on type
    let result: IngestionResult;
    let chunks;

    switch (resourceType) {
      case 'pdf':
        result = await this.pdfProcessor.process(resourcePath);
        break;
      case 'video':
        result = await this.videoProcessor.process(resourcePath);
        break;
      case 'web':
        result = await this.webScraper.process(resourcePath);
        break;
      default:
        throw new Error(`Unsupported resource type: ${resourceType}`);
    }

    if (!result.success) {
      logger.error(`Ingestion failed: ${result.error}`);
      return result;
    }

    // Note: In a real implementation, we'd need to return chunks from processors
    // For now, this is a placeholder showing the flow
    logger.info(`Ingestion complete: ${result.chunksCreated} chunks created`);

    return result;
  }

  /**
   * Answer a question using RAG
   */
  async answer(
    question: string,
    retrievalOptions?: RetrievalOptions,
    generationOptions?: GenerationOptions
  ): Promise<RAGResponse> {
    await this.ensureInitialized();

    const startTime = Date.now();

    logger.info(`Answering question: "${question}"`);

    // Step 1: Retrieve relevant chunks
    const retrievalStart = Date.now();
    const searchResults = await this.retriever.retrieve(question, retrievalOptions);
    const retrievalTime = Date.now() - retrievalStart;

    if (searchResults.length === 0) {
      logger.warn('No relevant results found');
      return {
        answer: 'I could not find any relevant information to answer your question.',
        sources: [],
        citations: [],
        metadata: {
          retrievalTime,
          generationTime: 0,
          totalTime: Date.now() - startTime,
        },
      };
    }

    // Step 2: Generate response
    const response = await this.generator.generate(question, searchResults, generationOptions);

    // Step 3: Calculate confidence score (with query for semantic alignment)
    response.confidence = calculateConfidence(response, searchResults, question);

    // Update metadata
    response.metadata.retrievalTime = retrievalTime;
    response.metadata.totalTime = Date.now() - startTime;

    logger.info(`Answer generated successfully in ${response.metadata.totalTime}ms (confidence: ${response.confidence.level})`);

    return response;
  }

  /**
   * Answer a question using RAG with streaming response
   * @param onChunk - Callback function called for each chunk of text
   */
  async answerStream(
    question: string,
    onChunk: (chunk: string) => void,
    retrievalOptions?: RetrievalOptions,
    generationOptions?: GenerationOptions
  ): Promise<RAGResponse> {
    await this.ensureInitialized();

    const startTime = Date.now();

    logger.info(`Answering question with streaming: "${question}"`);

    // Step 1: Retrieve relevant chunks
    const retrievalStart = Date.now();
    const searchResults = await this.retriever.retrieve(question, retrievalOptions);
    const retrievalTime = Date.now() - retrievalStart;

    logger.info(`Retrieved ${searchResults.length} results in ${retrievalTime}ms`);

    if (searchResults.length === 0) {
      logger.warn('No relevant results found');
      const noResultsMessage = 'I could not find any relevant information to answer your question.';
      onChunk(noResultsMessage);
      return {
        answer: noResultsMessage,
        sources: [],
        citations: [],
        metadata: {
          retrievalTime,
          generationTime: 0,
          totalTime: Date.now() - startTime,
        },
      };
    }

    // Step 2: Generate streaming response
    const response = await this.generator.generateStream(
      question,
      searchResults,
      onChunk,
      generationOptions
    );

    // Step 3: Calculate confidence score (with query for semantic alignment)
    response.confidence = calculateConfidence(response, searchResults, question);

    // Update metadata
    response.metadata.retrievalTime = retrievalTime;
    response.metadata.totalTime = Date.now() - startTime;

    logger.info(`Streaming answer generated successfully in ${response.metadata.totalTime}ms (confidence: ${response.confidence.level})`);

    return response;
  }

  /**
   * Search the knowledge base
   */
  async search(query: string, options?: RetrievalOptions) {
    await this.ensureInitialized();
    return await this.retriever.retrieve(query, options);
  }

  /**
   * Get vector store statistics
   */
  async getStats() {
    await this.ensureInitialized();
    return await this.vectorStore.getStats();
  }

  /**
   * Delete a source from the knowledge base
   */
  async deleteSource(sourceId: string): Promise<void> {
    await this.ensureInitialized();
    await this.vectorStore.deleteBySourceId(sourceId);
    logger.info(`Deleted source: ${sourceId}`);
  }

  /**
   * Ensure the system is initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }
}

// Export singleton instance
export const rag = new MultiModalRAG();

