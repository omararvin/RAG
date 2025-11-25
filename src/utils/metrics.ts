/**
 * Performance Metrics and Monitoring System
 * Tracks operation timings, cache performance, and system health
 */

import { logger } from './logger.js';

export interface OperationMetrics {
  name: string;
  duration: number;
  timestamp: number;
  success: boolean;
  metadata?: Record<string, any>;
}

export interface CacheMetrics {
  hits: number;
  misses: number;
  hitRate: number;
  size: number;
}

export interface SystemMetrics {
  totalOperations: number;
  successfulOperations: number;
  failedOperations: number;
  averageLatency: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  cacheMetrics?: CacheMetrics;
}

/**
 * Metrics collector for monitoring RAG system performance
 */
export class MetricsCollector {
  private operations: OperationMetrics[] = [];
  private maxOperations: number;

  constructor(maxOperations: number = 10000) {
    this.maxOperations = maxOperations;
  }

  /**
   * Record an operation metric
   */
  recordOperation(
    name: string,
    duration: number,
    success: boolean = true,
    metadata?: Record<string, any>
  ): void {
    const metric: OperationMetrics = {
      name,
      duration,
      timestamp: Date.now(),
      success,
      metadata,
    };

    this.operations.push(metric);

    // Keep only recent operations to prevent memory issues
    if (this.operations.length > this.maxOperations) {
      this.operations.shift();
    }

    logger.debug(`Recorded metric: ${name} (${duration}ms)`, { success, metadata });
  }

  /**
   * Get metrics for a specific operation type
   */
  getOperationMetrics(operationName: string): OperationMetrics[] {
    return this.operations.filter(op => op.name === operationName);
  }

  /**
   * Calculate system-wide metrics
   */
  getSystemMetrics(): SystemMetrics {
    const totalOps = this.operations.length;
    const successfulOps = this.operations.filter(op => op.success).length;
    const failedOps = totalOps - successfulOps;

    const durations = this.operations.map(op => op.duration).sort((a, b) => a - b);
    const avgLatency = durations.reduce((sum, d) => sum + d, 0) / durations.length || 0;

    return {
      totalOperations: totalOps,
      successfulOperations: successfulOps,
      failedOperations: failedOps,
      averageLatency: avgLatency,
      p50Latency: this.percentile(durations, 0.5),
      p95Latency: this.percentile(durations, 0.95),
      p99Latency: this.percentile(durations, 0.99),
    };
  }

  /**
   * Get metrics for a specific time window
   */
  getMetricsForWindow(windowMs: number): SystemMetrics {
    const cutoff = Date.now() - windowMs;
    const recentOps = this.operations.filter(op => op.timestamp >= cutoff);

    const successfulOps = recentOps.filter(op => op.success).length;
    const durations = recentOps.map(op => op.duration).sort((a, b) => a - b);
    const avgLatency = durations.reduce((sum, d) => sum + d, 0) / durations.length || 0;

    return {
      totalOperations: recentOps.length,
      successfulOperations: successfulOps,
      failedOperations: recentOps.length - successfulOps,
      averageLatency: avgLatency,
      p50Latency: this.percentile(durations, 0.5),
      p95Latency: this.percentile(durations, 0.95),
      p99Latency: this.percentile(durations, 0.99),
    };
  }

  /**
   * Calculate percentile from sorted array
   */
  private percentile(sortedArray: number[], p: number): number {
    if (sortedArray.length === 0) return 0;
    const index = Math.ceil(sortedArray.length * p) - 1;
    return sortedArray[Math.max(0, index)];
  }

  /**
   * Get operation breakdown by type
   */
  getOperationBreakdown(): Record<string, { count: number; avgDuration: number }> {
    const breakdown: Record<string, { count: number; totalDuration: number }> = {};

    for (const op of this.operations) {
      if (!breakdown[op.name]) {
        breakdown[op.name] = { count: 0, totalDuration: 0 };
      }
      breakdown[op.name].count++;
      breakdown[op.name].totalDuration += op.duration;
    }

    const result: Record<string, { count: number; avgDuration: number }> = {};
    for (const [name, data] of Object.entries(breakdown)) {
      result[name] = {
        count: data.count,
        avgDuration: data.totalDuration / data.count,
      };
    }

    return result;
  }

  /**
   * Clear all metrics
   */
  clear(): void {
    this.operations = [];
    logger.info('Metrics cleared');
  }

  /**
   * Export metrics as JSON
   */
  export(): string {
    return JSON.stringify({
      systemMetrics: this.getSystemMetrics(),
      operationBreakdown: this.getOperationBreakdown(),
      timestamp: Date.now(),
    }, null, 2);
  }
}

// Global metrics collector instance
export const metrics = new MetricsCollector();

