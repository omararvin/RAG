# Performance Monitoring Guide

**Version**: 1.7.0  
**Last Updated**: 2025-11-24

---

## Overview

The Multi-Modal RAG system now includes a comprehensive performance monitoring system that tracks operation timings, success rates, and provides detailed metrics for debugging and optimization.

---

## Quick Start

### Basic Usage

```typescript
import { metrics } from './utils/metrics.js';

// Record an operation
const startTime = Date.now();
try {
  const result = await performOperation();
  metrics.recordOperation('retrieval', Date.now() - startTime, true);
} catch (error) {
  metrics.recordOperation('retrieval', Date.now() - startTime, false);
}
```

### Get System Metrics

```typescript
const systemMetrics = metrics.getSystemMetrics();

console.log(`Total operations: ${systemMetrics.totalOperations}`);
console.log(`Success rate: ${(systemMetrics.successfulOperations / systemMetrics.totalOperations * 100).toFixed(2)}%`);
console.log(`Average latency: ${systemMetrics.averageLatency.toFixed(2)}ms`);
console.log(`P50 latency: ${systemMetrics.p50Latency.toFixed(2)}ms`);
console.log(`P95 latency: ${systemMetrics.p95Latency.toFixed(2)}ms`);
console.log(`P99 latency: ${systemMetrics.p99Latency.toFixed(2)}ms`);
```

---

## Features

### 1. Operation Timing

Track how long operations take:

```typescript
import { metrics } from './utils/metrics.js';

const startTime = Date.now();
const result = await rag.search('query');
metrics.recordOperation('search', Date.now() - startTime, true, {
  topK: 10,
  resultCount: result.length
});
```

### 2. Success/Failure Tracking

Monitor operation success rates:

```typescript
try {
  await operation();
  metrics.recordOperation('operation', duration, true);
} catch (error) {
  metrics.recordOperation('operation', duration, false, {
    error: error.message
  });
}
```

### 3. Time-Window Metrics

Get metrics for specific time periods:

```typescript
// Last hour
const hourlyMetrics = metrics.getMetricsForWindow(3600000);

// Last 5 minutes
const recentMetrics = metrics.getMetricsForWindow(300000);

console.log(`Recent P95 latency: ${recentMetrics.p95Latency}ms`);
```

### 4. Operation Breakdown

See which operations are slowest:

```typescript
const breakdown = metrics.getOperationBreakdown();

for (const [name, data] of Object.entries(breakdown)) {
  console.log(`${name}: ${data.count} calls, avg ${data.avgDuration.toFixed(2)}ms`);
}
```

### 5. Export for Dashboards

Export metrics as JSON for external dashboards:

```typescript
const json = metrics.export();
console.log(json);

// Output:
// {
//   "systemMetrics": {
//     "totalOperations": 1234,
//     "successfulOperations": 1200,
//     "failedOperations": 34,
//     "averageLatency": 234.5,
//     "p50Latency": 180,
//     "p95Latency": 450,
//     "p99Latency": 890
//   },
//   "operationBreakdown": {
//     "retrieval": { "count": 500, "avgDuration": 234.5 },
//     "generation": { "count": 500, "avgDuration": 1234.5 }
//   },
//   "timestamp": 1700000000000
// }
```

---

## Common Use Cases

### 1. Monitor Query Performance

```typescript
async function monitoredSearch(query: string) {
  const startTime = Date.now();
  try {
    const results = await rag.search(query);
    metrics.recordOperation('search', Date.now() - startTime, true, {
      query,
      resultCount: results.length
    });
    return results;
  } catch (error) {
    metrics.recordOperation('search', Date.now() - startTime, false, {
      query,
      error: error.message
    });
    throw error;
  }
}
```

### 2. Track Cache Performance

```typescript
const cacheHits = metrics.getOperationMetrics('cache_hit').length;
const cacheMisses = metrics.getOperationMetrics('cache_miss').length;
const hitRate = cacheHits / (cacheHits + cacheMisses);

console.log(`Cache hit rate: ${(hitRate * 100).toFixed(2)}%`);
```

### 3. Identify Bottlenecks

```typescript
const breakdown = metrics.getOperationBreakdown();
const sorted = Object.entries(breakdown)
  .sort((a, b) => b[1].avgDuration - a[1].avgDuration);

console.log('Slowest operations:');
sorted.slice(0, 5).forEach(([name, data]) => {
  console.log(`  ${name}: ${data.avgDuration.toFixed(2)}ms (${data.count} calls)`);
});
```

---

## Best Practices

1. **Record All Operations**: Track all major operations for complete visibility
2. **Include Metadata**: Add relevant context to help debug issues
3. **Monitor Regularly**: Check metrics periodically to catch issues early
4. **Set Alerts**: Create alerts for high latency or error rates
5. **Export for Analysis**: Use JSON export for long-term trend analysis

---

## API Reference

### `MetricsCollector`

#### `recordOperation(name, duration, success, metadata?)`
Record an operation metric.

**Parameters**:
- `name` (string): Operation name
- `duration` (number): Duration in milliseconds
- `success` (boolean): Whether operation succeeded
- `metadata` (object, optional): Additional context

#### `getSystemMetrics()`
Get system-wide metrics.

**Returns**: `SystemMetrics` object

#### `getMetricsForWindow(windowMs)`
Get metrics for a specific time window.

**Parameters**:
- `windowMs` (number): Time window in milliseconds

**Returns**: `SystemMetrics` object

#### `getOperationBreakdown()`
Get breakdown of operations by type.

**Returns**: Object with operation names and stats

#### `export()`
Export metrics as JSON string.

**Returns**: JSON string

#### `clear()`
Clear all metrics.

---

**For more information, see the source code at `src/utils/metrics.ts`**

