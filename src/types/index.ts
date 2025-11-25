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

/**
 * Enriched metadata extracted from chunk content
 */
export interface EnrichedMetadata {
  keyphrases?: string[];        // Key topics/concepts
  entities?: string[];          // Named entities (people, orgs, locations)
  potentialQuestions?: string[]; // Questions this chunk could answer
  summary?: string;             // Brief summary
}

export type ChunkMetadata = PDFMetadata | VideoMetadata | WebMetadata;

export interface Chunk {
  id: string;
  text: string;
  metadata: ChunkMetadata & {
    enriched?: EnrichedMetadata;
    compositeComponents?: string[];
    chunkingStrategy?: string;
    hasContextualHeader?: boolean; // Whether chunk has contextual header prepended
    section?: string; // Section/hierarchy information (if available)
  };
  embedding?: number[]; // Dense vector (jina-embeddings-v3)
  sparseVector?: SparseVector; // Sparse vector for BM25
  parentChunkId?: string; // Reference to parent chunk (for child chunks)
  childChunkIds?: string[]; // References to child chunks (for parent chunks)
}

/**
 * Sparse vector representation for BM25
 */
export interface SparseVector {
  indices: number[];
  values: number[];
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
  useQueryClassification?: boolean; // Enable adaptive retrieval based on query type
  useMMR?: boolean;           // Enable Maximal Marginal Relevance for diversity
  mmrLambda?: number;         // Balance between relevance (1.0) and diversity (0.0)
}

export interface GenerationOptions {
  maxTokens?: number;
  temperature?: number;
  includeCitations?: boolean;
}

export interface ConfidenceScore {
  overall: number; // 0-1
  retrieval: number; // 0-1
  sourceConsistency: number; // 0-1
  answerQuality: number; // 0-1
  level: 'very_high' | 'high' | 'medium' | 'low' | 'very_low';
  explanation: string;
}

export interface RAGResponse {
  answer: string;
  sources: SearchResult[];
  citations: Citation[];
  confidence?: ConfidenceScore;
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

/**
 * Qdrant filter condition types
 */
export interface QdrantMatchCondition {
  key: string;
  match: {
    value?: string | number | boolean;
    any?: Array<string | number>;
  };
}

export interface QdrantRangeCondition {
  key: string;
  range: {
    gte?: string | number;
    lte?: string | number;
    gt?: string | number;
    lt?: string | number;
  };
}

export type QdrantCondition = QdrantMatchCondition | QdrantRangeCondition;

export interface QdrantFilter {
  must?: QdrantCondition[];
  should?: QdrantCondition[];
  must_not?: QdrantCondition[];
}

/**
 * Filter options for vector search
 */
export interface VectorSearchFilter {
  sourceTypes?: SourceType[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  specificSources?: string[];
}

export interface VectorSearchOptions {
  query: string | number[];
  topK: number;
  filter?: VectorSearchFilter;
}

/**
 * Vector store collection statistics
 */
export interface VectorStoreStats {
  pointsCount: number;
  segmentsCount: number;
  status: string;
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

