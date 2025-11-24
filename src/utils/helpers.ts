/**
 * Helper utility functions for the RAG system
 */

import crypto from 'crypto';
import type { ChunkMetadata, Citation } from '../types/index.js';

/**
 * Generate a unique ID for a chunk
 */
export function generateChunkId(sourceId: string, chunkIndex: number): string {
  const hash = crypto.createHash('sha256');
  hash.update(`${sourceId}-${chunkIndex}-${Date.now()}`);
  return hash.digest('hex').substring(0, 16);
}

/**
 * Format a citation based on source type
 */
export function formatCitation(metadata: ChunkMetadata): string {
  switch (metadata.sourceType) {
    case 'pdf':
      return `[${metadata.title}, p. ${metadata.pageNumber}]`;
    
    case 'video':
      const startTime = formatTimestamp(metadata.timestampStart);
      const endTime = formatTimestamp(metadata.timestampEnd);
      return `[${metadata.title}, ${startTime}-${endTime}]`;
    
    case 'web':
      return `[${metadata.title}](${metadata.url})`;
    
    default:
      return `[${metadata.title}]`;
  }
}

/**
 * Format seconds to MM:SS or HH:MM:SS
 */
export function formatTimestamp(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Batch an array into smaller chunks
 */
export function batchArray<T>(array: T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

/**
 * Sleep for a specified number of milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error | undefined;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (i < maxRetries - 1) {
        const delay = baseDelay * Math.pow(2, i);
        await sleep(delay);
      }
    }
  }
  
  throw lastError;
}

/**
 * Truncate text to a maximum length
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - 3) + '...';
}

/**
 * Extract domain from URL
 */
export function extractDomain(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return 'unknown';
  }
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Count tokens (approximate)
 */
export function estimateTokenCount(text: string): number {
  // Rough estimate: 1 token ≈ 4 characters
  return Math.ceil(text.length / 4);
}

