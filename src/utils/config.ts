/**
 * Configuration loader for the RAG system
 */

import { config as dotenvConfig } from 'dotenv';
import type { Config } from '../types/index.js';

// Load environment variables
dotenvConfig();

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvVarOptional(key: string, defaultValue?: string): string | undefined {
  return process.env[key] || defaultValue;
}

function getEnvVarNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  return value ? parseInt(value, 10) : defaultValue;
}

export function loadConfig(): Config {
  return {
    jina: {
      apiKey: getEnvVar('JINA_API_KEY'),
      embeddingModel: getEnvVar('EMBEDDING_MODEL', 'jina-embeddings-v3'),
      rerankerModel: getEnvVar('RERANKER_MODEL', 'jina-reranker-v3'),
    },
    anthropic: {
      apiKey: getEnvVar('ANTHROPIC_API_KEY'),
      model: getEnvVar('LLM_MODEL', 'claude-3-5-sonnet-20241022'),
    },
    qdrant: {
      url: getEnvVar('QDRANT_URL', 'http://localhost:6333'),
      apiKey: getEnvVarOptional('QDRANT_API_KEY'),
      collectionName: getEnvVar('QDRANT_COLLECTION_NAME', 'multimodal_rag'),
    },
    chunking: {
      pdf: {
        chunkSize: getEnvVarNumber('PDF_CHUNK_SIZE', 1024),
        overlap: getEnvVarNumber('PDF_CHUNK_OVERLAP', 128),
      },
      video: {
        chunkDuration: getEnvVarNumber('VIDEO_CHUNK_DURATION', 45),
      },
      web: {
        chunkSize: getEnvVarNumber('WEB_CHUNK_SIZE', 512),
      },
    },
    processing: {
      batchSize: getEnvVarNumber('BATCH_SIZE', 32),
      maxConcurrentRequests: getEnvVarNumber('MAX_CONCURRENT_REQUESTS', 5),
    },
  };
}

export const config = loadConfig();

