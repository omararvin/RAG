/**
 * Input validation utilities for the RAG system
 * Provides comprehensive validation for user inputs and API parameters
 */

import { ValidationError } from './errors.js';
import type { SourceType } from '../types/index.js';

/**
 * Validate URL format and safety
 */
export function validateUrl(url: string): void {
  if (!url || typeof url !== 'string') {
    throw new ValidationError('URL must be a non-empty string', { url });
  }

  // Check for valid URL format
  let urlObj: URL;
  try {
    urlObj = new URL(url);
  } catch (error) {
    throw new ValidationError('Invalid URL format', { url, error: (error as Error).message });
  }

  // Only allow http and https protocols
  if (!['http:', 'https:'].includes(urlObj.protocol)) {
    throw new ValidationError('URL must use http or https protocol', {
      url,
      protocol: urlObj.protocol,
    });
  }

  // Prevent localhost/private IP access in production
  const hostname = urlObj.hostname.toLowerCase();
  const privatePatterns = [
    /^localhost$/i,
    /^127\./,
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^::1$/,
    /^fe80:/,
  ];

  if (process.env.NODE_ENV === 'production') {
    for (const pattern of privatePatterns) {
      if (pattern.test(hostname)) {
        throw new ValidationError('Private/localhost URLs are not allowed in production', {
          url,
          hostname,
        });
      }
    }
  }
}

/**
 * Validate file path
 */
export function validateFilePath(filePath: string): void {
  if (!filePath || typeof filePath !== 'string') {
    throw new ValidationError('File path must be a non-empty string', { filePath });
  }

  // Prevent path traversal attacks
  if (filePath.includes('..')) {
    throw new ValidationError('File path cannot contain ".." (path traversal)', { filePath });
  }

  // Prevent absolute paths outside allowed directories
  if (filePath.startsWith('/') && !filePath.startsWith('/Users/') && !filePath.startsWith('/home/')) {
    throw new ValidationError('Absolute paths outside user directories are not allowed', { filePath });
  }
}

/**
 * Validate source type
 */
export function validateSourceType(sourceType: string): asserts sourceType is SourceType {
  const validTypes: SourceType[] = ['pdf', 'video', 'web'];
  if (!validTypes.includes(sourceType as SourceType)) {
    throw new ValidationError('Invalid source type', {
      sourceType,
      validTypes,
    });
  }
}

/**
 * Validate query string
 */
export function validateQuery(query: string): void {
  if (!query || typeof query !== 'string') {
    throw new ValidationError('Query must be a non-empty string', { query });
  }

  const trimmedQuery = query.trim();
  if (trimmedQuery.length === 0) {
    throw new ValidationError('Query cannot be empty or whitespace only', { query });
  }

  if (trimmedQuery.length > 10000) {
    throw new ValidationError('Query is too long (max 10000 characters)', {
      query: trimmedQuery.substring(0, 100) + '...',
      length: trimmedQuery.length,
    });
  }
}

/**
 * Validate topK parameter
 */
export function validateTopK(topK: number): void {
  if (!Number.isInteger(topK) || topK < 1 || topK > 100) {
    throw new ValidationError('topK must be an integer between 1 and 100', { topK });
  }
}

/**
 * Validate temperature parameter
 */
export function validateTemperature(temperature: number): void {
  if (typeof temperature !== 'number' || temperature < 0 || temperature > 2) {
    throw new ValidationError('Temperature must be a number between 0 and 2', { temperature });
  }
}

/**
 * Validate max tokens parameter
 */
export function validateMaxTokens(maxTokens: number): void {
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 100000) {
    throw new ValidationError('maxTokens must be an integer between 1 and 100000', { maxTokens });
  }
}

/**
 * Sanitize text input (remove potentially harmful content)
 */
export function sanitizeText(text: string): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  // Remove null bytes
  let sanitized = text.replace(/\0/g, '');

  // Remove control characters except newlines and tabs
  sanitized = sanitized.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  // Trim excessive whitespace
  sanitized = sanitized.replace(/\s+/g, ' ').trim();

  return sanitized;
}

/**
 * Validate API key format
 */
export function validateApiKey(apiKey: string, serviceName: string): void {
  if (!apiKey || typeof apiKey !== 'string') {
    throw new ValidationError(`${serviceName} API key must be a non-empty string`, {
      serviceName,
    });
  }

  if (apiKey.trim().length < 10) {
    throw new ValidationError(`${serviceName} API key appears to be invalid (too short)`, {
      serviceName,
      length: apiKey.length,
    });
  }
}

