/**
 * Core type definitions for the multi-modal RAG system
 */

export type SourceType = 'pdf' | 'video' | 'web';

export interface BaseMetadata {
  sourceType: SourceType;
  sourceId: string;
  title: string;
  chunkIndex: number;
  totalChunks: number;
  createdAt: Date;
}

export interface PDFMetadata extends BaseMetadata {
  sourceType: 'pdf';
  pageNumber: number;
  author?: string;
  filePath: string;
}

export interface VideoMetadata extends BaseMetadata {
  sourceType: 'video';
  timestampStart: number; // seconds
  timestampEnd: number; // seconds
  duration: number;
  filePath: string;
  frameDescription?: string;
}

export interface WebMetadata extends BaseMetadata {
  sourceType: 'web';
  url: string;
  publishDate?: Date;
  author?: string;
  domain: string;
}

export type ChunkMetadata = PDFMetadata | VideoMetadata | WebMetadata;

export interface Chunk {
  id: string;
  text: string;
  metadata: ChunkMetadata;
  embedding?: number[];
}

export interface SearchResult {
  chunk: Chunk;
  score: number;
  rank?: number;
}

export interface RetrievalOptions {
  topK?: number;
  sourceTypes?: SourceType[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  specificSources?: string[];
}

export interface GenerationOptions {
  maxTokens?: number;
  temperature?: number;
  includeCitations?: boolean;
}

export interface RAGResponse {
  answer: string;
  sources: SearchResult[];
  citations: Citation[];
  metadata: {
    retrievalTime: number;
    generationTime: number;
    totalTime: number;
  };
}

export interface Citation {
  text: string;
  source: ChunkMetadata;
  formattedCitation: string;
}

export interface IngestionResult {
  success: boolean;
  sourceId: string;
  sourceType: SourceType;
  chunksCreated: number;
  error?: string;
}

export interface EmbeddingBatch {
  texts: string[];
  chunkIds: string[];
}

export interface VectorSearchOptions {
  query: string;
  topK: number;
  filter?: Record<string, any>;
}

export interface Config {
  jina: {
    apiKey: string;
    embeddingModel: string;
    rerankerModel: string;
  };
  anthropic: {
    apiKey: string;
    model: string;
  };
  qdrant: {
    url: string;
    apiKey?: string;
    collectionName: string;
  };
  chunking: {
    pdf: {
      chunkSize: number;
      overlap: number;
    };
    video: {
      chunkDuration: number;
    };
    web: {
      chunkSize: number;
    };
  };
  processing: {
    batchSize: number;
    maxConcurrentRequests: number;
  };
}

