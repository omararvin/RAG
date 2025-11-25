/**
 * Custom error classes for the RAG system
 * Provides structured error handling with context
 */

/**
 * Base error class for all RAG system errors
 */
export class RAGError extends Error {
  public readonly code: string;
  public readonly context?: Record<string, any>;
  public readonly cause?: Error;

  constructor(
    message: string,
    options?: {
      code?: string;
      context?: Record<string, any>;
      cause?: Error;
    }
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = options?.code || 'RAG_ERROR';
    this.context = options?.context;
    this.cause = options?.cause;

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * Convert error to JSON for logging
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      context: this.context,
      stack: this.stack,
      cause: this.cause?.message,
    };
  }
}

/**
 * Configuration-related errors
 */
export class ConfigurationError extends RAGError {
  constructor(message: string, context?: Record<string, any>) {
    super(message, { code: 'CONFIG_ERROR', context });
  }
}

/**
 * Ingestion-related errors
 */
export class IngestionError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'INGESTION_ERROR', context, cause });
  }
}

/**
 * Embedding-related errors
 */
export class EmbeddingError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'EMBEDDING_ERROR', context, cause });
  }
}

/**
 * Vector store-related errors
 */
export class VectorStoreError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'VECTOR_STORE_ERROR', context, cause });
  }
}

/**
 * Retrieval-related errors
 */
export class RetrievalError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'RETRIEVAL_ERROR', context, cause });
  }
}

/**
 * Generation-related errors
 */
export class GenerationError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'GENERATION_ERROR', context, cause });
  }
}

/**
 * Validation-related errors
 */
export class ValidationError extends RAGError {
  constructor(message: string, context?: Record<string, any>) {
    super(message, { code: 'VALIDATION_ERROR', context });
  }
}

/**
 * API-related errors (external services)
 */
export class APIError extends RAGError {
  public readonly statusCode?: number;
  public readonly service?: string;

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      service?: string;
      context?: Record<string, any>;
      cause?: Error;
    }
  ) {
    super(message, {
      code: 'API_ERROR',
      context: options?.context,
      cause: options?.cause,
    });
    this.statusCode = options?.statusCode;
    this.service = options?.service;
  }

  toJSON(): Record<string, any> {
    return {
      ...super.toJSON(),
      statusCode: this.statusCode,
      service: this.service,
    };
  }
}

/**
 * Rate limiting errors
 */
export class RateLimitError extends RAGError {
  public readonly retryAfter?: number;
  public readonly statusCode: number = 429;
  public readonly service?: string;

  constructor(
    message: string,
    options?: {
      retryAfter?: number;
      service?: string;
      context?: Record<string, any>;
    }
  ) {
    super(message, {
      code: 'RATE_LIMIT_ERROR',
      context: options?.context,
    });
    this.retryAfter = options?.retryAfter;
    this.service = options?.service;
  }

  toJSON(): Record<string, any> {
    return {
      ...super.toJSON(),
      statusCode: this.statusCode,
      service: this.service,
      retryAfter: this.retryAfter,
    };
  }
}

/**
 * Evaluation-related errors
 */
export class EvaluationError extends RAGError {
  constructor(message: string, context?: Record<string, any>, cause?: Error) {
    super(message, { code: 'EVALUATION_ERROR', context, cause });
  }
}

