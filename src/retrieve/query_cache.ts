/**
 * Query Cache - LRU cache for query results
 * Reduces latency and API costs by caching retrieval results
 */

import type { SearchResult, RetrievalOptions } from '../types/index.js';
import { logger } from '../utils/logger.js';

export interface CacheConfig {
  maxSize: number;        // Max number of cached queries
  ttl: number;           // Time to live in milliseconds
  enabled: boolean;      // Enable/disable caching
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  size: number;
  maxSize: number;
}

interface CachedResult {
  results: SearchResult[];
  timestamp: number;
  expiresAt: number;
}

/**
 * LRU cache for query results
 * Implements Least Recently Used eviction policy
 */
export class QueryCache {
  private cache: Map<string, CachedResult>;
  private accessOrder: string[]; // Track access order for LRU
  private hits: number = 0;
  private misses: number = 0;
  private config: CacheConfig;

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      maxSize: config.maxSize || 1000,
      ttl: config.ttl || 3600000, // 1 hour default
      enabled: config.enabled !== undefined ? config.enabled : true,
    };
    this.cache = new Map();
    this.accessOrder = [];

    logger.info(`Query cache initialized: maxSize=${this.config.maxSize}, ttl=${this.config.ttl}ms, enabled=${this.config.enabled}`);
  }

  /**
   * Get cached results for a query
   * Returns null if not found or expired
   */
  get(query: string, options: RetrievalOptions = {}): SearchResult[] | null {
    if (!this.config.enabled) {
      return null;
    }

    const key = this.generateKey(query, options);
    const cached = this.cache.get(key);

    if (!cached) {
      this.misses++;
      logger.debug(`Cache miss for query: "${query}"`);
      return null;
    }

    // Check if expired
    if (Date.now() > cached.expiresAt) {
      this.cache.delete(key);
      this.removeFromAccessOrder(key);
      this.misses++;
      logger.debug(`Cache expired for query: "${query}"`);
      return null;
    }

    // Update access order (move to end = most recently used)
    this.updateAccessOrder(key);
    this.hits++;
    logger.debug(`Cache hit for query: "${query}"`);
    return cached.results;
  }

  /**
   * Cache results for a query
   */
  set(query: string, options: RetrievalOptions = {}, results: SearchResult[]): void {
    if (!this.config.enabled) {
      return;
    }

    const key = this.generateKey(query, options);
    const now = Date.now();

    // Evict least recently used if at capacity
    if (this.cache.size >= this.config.maxSize && !this.cache.has(key)) {
      this.evictLRU();
    }

    this.cache.set(key, {
      results,
      timestamp: now,
      expiresAt: now + this.config.ttl,
    });

    this.updateAccessOrder(key);
    logger.debug(`Cached results for query: "${query}" (${results.length} results)`);
  }

  /**
   * Generate deterministic cache key from query and options
   */
  private generateKey(query: string, options: RetrievalOptions): string {
    // Normalize query (lowercase, trim)
    const normalizedQuery = query.toLowerCase().trim();

    // Create deterministic key from query and relevant options
    const keyObj = {
      query: normalizedQuery,
      topK: options.topK || 5,
      sourceTypes: options.sourceTypes?.sort() || [],
      specificSources: options.specificSources?.sort() || [],
      dateRange: options.dateRange || null,
    };

    return JSON.stringify(keyObj);
  }

  /**
   * Update access order for LRU eviction
   */
  private updateAccessOrder(key: string): void {
    // Remove from current position
    this.removeFromAccessOrder(key);
    // Add to end (most recently used)
    this.accessOrder.push(key);
  }

  /**
   * Remove key from access order
   */
  private removeFromAccessOrder(key: string): void {
    const index = this.accessOrder.indexOf(key);
    if (index !== -1) {
      this.accessOrder.splice(index, 1);
    }
  }

  /**
   * Evict least recently used entry
   */
  private evictLRU(): void {
    if (this.accessOrder.length === 0) {
      return;
    }

    const lruKey = this.accessOrder[0];
    this.cache.delete(lruKey);
    this.accessOrder.shift();
    logger.debug(`Evicted LRU entry: ${lruKey}`);
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? this.hits / total : 0,
      size: this.cache.size,
      maxSize: this.config.maxSize,
    };
  }

  /**
   * Clear all cached entries
   */
  clear(): void {
    this.cache.clear();
    this.accessOrder = [];
    this.hits = 0;
    this.misses = 0;
    logger.info('Query cache cleared');
  }

  /**
   * Enable or disable caching
   */
  setEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    logger.info(`Query cache ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if caching is enabled
   */
  isEnabled(): boolean {
    return this.config.enabled;
  }
}

