# Cycle 24: Phase 1 Implementation Plan - Quick Wins

**Date**: 2025-11-25  
**Timeline**: Week 1-2 (10-12 days)  
**Goal**: Implement 4 high-impact, low-medium effort features  
**Expected Impact**: +20-30% overall improvement

---

## 🎯 Features to Implement

### 1. Adaptive Retrieval ⭐⭐⭐⭐⭐
**Timeline**: 3-4 days  
**Impact**: 15-25% efficiency improvement  
**Complexity**: Medium

### 2. Proposition Chunking ⭐⭐⭐⭐⭐
**Timeline**: 3-4 days  
**Impact**: 10-15% precision improvement  
**Complexity**: Medium

### 3. Enhanced Contextual Headers ⭐⭐⭐⭐
**Timeline**: 1-2 days  
**Impact**: 8-12% context quality improvement  
**Complexity**: Low

### 4. Query Routing ⭐⭐⭐⭐
**Timeline**: 2-3 days  
**Impact**: 10-15% efficiency improvement  
**Complexity**: Low-Medium

---

## 📋 Feature 1: Adaptive Retrieval

### Overview
Dynamic top-k adjustment based on query complexity. Simple queries get fewer documents, complex queries get more with multi-step retrieval.

### Architecture
```typescript
// src/retrieve/adaptive_retriever.ts

interface QueryComplexity {
  score: number; // 0-1, higher = more complex
  factors: {
    wordCount: number;
    hasComparison: boolean;
    hasMultipleEntities: boolean;
    requiresReasoning: boolean;
    hasTemporalAspect: boolean;
  };
  category: 'simple' | 'moderate' | 'complex' | 'very_complex';
}

interface AdaptiveRetrievalStrategy {
  topK: number;
  useMultiQuery: boolean;
  useGraphTraversal: boolean; // Future
  useRecursiveRetrieval: boolean;
  diversityWeight: number; // For MMR
}

class AdaptiveRetriever {
  async analyzeComplexity(query: string): Promise<QueryComplexity>;
  async selectStrategy(complexity: QueryComplexity): Promise<AdaptiveRetrievalStrategy>;
  async retrieve(query: string, options?: RetrievalOptions): Promise<SearchResult[]>;
}
```

### Implementation Steps

#### Day 1: Query Complexity Analyzer
**File**: `src/retrieve/query_complexity_analyzer.ts`

**Features**:
- Word count analysis
- Comparison detection (vs, versus, compared to, etc.)
- Multi-entity detection (NER or simple heuristics)
- Reasoning indicators (why, how, explain, etc.)
- Temporal aspect detection (when, history, timeline, etc.)
- Complexity scoring algorithm

**Tests**: `tests/query_complexity_analyzer.test.ts`
- Test simple queries (score < 0.3)
- Test moderate queries (score 0.3-0.6)
- Test complex queries (score 0.6-0.8)
- Test very complex queries (score > 0.8)

#### Day 2: Strategy Selector
**File**: `src/retrieve/retrieval_strategy_selector.ts`

**Strategy Mapping**:
```typescript
Simple (0-0.3):
  - topK: 3-5
  - useMultiQuery: false
  - useRecursiveRetrieval: false
  - diversityWeight: 0.3

Moderate (0.3-0.6):
  - topK: 5-8
  - useMultiQuery: false
  - useRecursiveRetrieval: false
  - diversityWeight: 0.5

Complex (0.6-0.8):
  - topK: 8-12
  - useMultiQuery: true
  - useRecursiveRetrieval: true
  - diversityWeight: 0.7

Very Complex (0.8-1.0):
  - topK: 12-15
  - useMultiQuery: true
  - useRecursiveRetrieval: true
  - diversityWeight: 0.8
```

**Tests**: `tests/retrieval_strategy_selector.test.ts`

#### Day 3: Adaptive Retriever Integration
**File**: `src/retrieve/adaptive_retriever.ts`

**Features**:
- Integrate complexity analyzer
- Integrate strategy selector
- Implement adaptive retrieval flow
- Add performance monitoring
- Add fallback strategies

**Tests**: `tests/adaptive_retriever.test.ts`
- Integration tests with real queries
- Performance benchmarks
- Edge case handling

#### Day 4: Integration & Documentation
- Update `src/retrieve/retriever.ts` to use adaptive retrieval
- Add configuration options
- Write usage examples
- Update documentation
- Performance benchmarking

---

## 📋 Feature 2: Proposition Chunking

### Overview
Extract atomic, self-contained facts from documents instead of fixed-size chunks. Improves retrieval precision by 10-15%.

### Architecture
```typescript
// src/ingest/proposition_chunker.ts

interface Proposition {
  id: string;
  content: string; // Self-contained fact
  sourceChunkId: string;
  metadata: {
    isKeyFact: boolean;
    entities: string[];
    topic: string;
    confidence: number;
  };
}

interface PropositionChunkerOptions {
  model?: string; // LLM for extraction
  maxPropositionsPerChunk?: number;
  minPropositionLength?: number;
  preserveContext?: boolean;
}

class PropositionChunker {
  async extractPropositions(text: string): Promise<Proposition[]>;
  async chunkDocument(document: string): Promise<Chunk[]>;
}
```

### Implementation Steps

#### Day 1: Proposition Extractor
**File**: `src/ingest/proposition_extractor.ts`

**Features**:
- LLM-based proposition extraction
- Self-contained fact validation
- Entity and topic identification
- Confidence scoring

**Prompt Engineering**:
```
Extract atomic, self-contained facts from the following text.
Each fact should:
1. Be independently understandable
2. Contain a single piece of information
3. Include necessary context (who, what, when, where)
4. Be factually accurate

Text: {text}

Return JSON array of propositions with:
- content: The self-contained fact
- entities: Key entities mentioned
- topic: Main topic/category
- isKeyFact: Whether this is a critical fact
```

**Tests**: `tests/proposition_extractor.test.ts`

#### Day 2: Proposition Chunker
**File**: `src/ingest/proposition_chunker.ts`

**Features**:
- Convert propositions to chunks
- Preserve metadata
- Handle proposition grouping
- Integration with existing chunkers

**Tests**: `tests/proposition_chunker.test.ts`

#### Day 3: Integration with Processors
**Updates**:
- `src/ingest/pdf_processor.ts` - Add proposition chunking option
- `src/ingest/video_processor.ts` - Add proposition chunking option
- `src/ingest/web_scraper.ts` - Add proposition chunking option

**Tests**: Integration tests for each processor

#### Day 4: Benchmarking & Documentation
- Compare against existing chunking strategies
- Measure precision improvement
- Document usage
- Update examples

---

## 📋 Feature 3: Enhanced Contextual Headers

### Overview
Improve existing contextual header implementation with richer metadata and better formatting.

### Current Implementation
- Basic document context
- Title and source
- Position information

### Enhancements Needed
```typescript
// src/ingest/contextual_header_generator.ts (enhance existing)

interface EnhancedContextualHeaderOptions {
  includeTitle: boolean;
  includeSource: boolean;
  includePosition: boolean;
  includeHierarchy: boolean;
  includeSummary: boolean; // NEW
  includeKeyEntities: boolean; // NEW
  includeTopic: boolean; // NEW
  includeTimestamp: boolean; // NEW
  separator: string;
  headerPrefix: string;
}

interface ChunkContext {
  documentTitle?: string;
  sourceUrl?: string;
  sourceType?: string;
  chunkIndex?: number;
  totalChunks?: number;
  sectionHierarchy?: string[]; // ["Chapter 1", "Section 1.2"]
  documentSummary?: string; // NEW
  keyEntities?: string[]; // NEW
  topic?: string; // NEW
  timestamp?: string; // NEW
}
```

### Implementation Steps

#### Day 1: Enhance Header Generator
**File**: `src/ingest/contextual_header_generator.ts`

**New Features**:
- Document summary generation (LLM-based)
- Key entity extraction
- Topic classification
- Timestamp handling
- Better formatting

**Tests**: Update `tests/contextual_header.test.ts`

#### Day 2: Integration & Documentation
- Update all processors to use enhanced headers
- Add configuration options
- Write examples
- Update documentation

---

## 📋 Feature 4: Query Routing

### Overview
Route queries to optimal retrieval strategy based on query type and characteristics.

### Architecture
```typescript
// src/retrieve/query_router.ts

type QueryType =
  | 'factual'        // Simple fact lookup
  | 'analytical'     // Requires reasoning
  | 'comparative'    // Comparing entities
  | 'temporal'       // Time-based
  | 'exploratory'    // Open-ended
  | 'multi_hop';     // Requires multiple steps

interface RoutingDecision {
  queryType: QueryType;
  recommendedStrategy: {
    retriever: 'vector' | 'hybrid' | 'graph';
    topK: number;
    useReranking: boolean;
    useMultiQuery: boolean;
    useDiversification: boolean;
    useRecursiveRetrieval: boolean;
  };
  confidence: number;
}

class QueryRouter {
  async classifyQuery(query: string): Promise<QueryType>;
  async route(query: string): Promise<RoutingDecision>;
  async executeRoute(query: string, decision: RoutingDecision): Promise<SearchResult[]>;
}
```

### Routing Rules
```typescript
Factual:
  - retriever: 'vector'
  - topK: 3
  - useReranking: true
  - useMultiQuery: false
  - useDiversification: false

Analytical:
  - retriever: 'hybrid'
  - topK: 8
  - useReranking: true
  - useMultiQuery: true
  - useDiversification: true

Comparative:
  - retriever: 'hybrid'
  - topK: 10
  - useReranking: true
  - useMultiQuery: false
  - useDiversification: true (high weight)

Temporal:
  - retriever: 'hybrid'
  - topK: 8
  - useReranking: true
  - useMultiQuery: false
  - useDiversification: false
  - Add temporal filtering

Multi-hop:
  - retriever: 'graph' (future) or 'hybrid'
  - topK: 12
  - useReranking: true
  - useMultiQuery: true
  - useRecursiveRetrieval: true
```

### Implementation Steps

#### Day 1: Query Classifier
**File**: `src/retrieve/query_type_classifier.ts`

**Features**:
- Pattern-based classification
- LLM-based classification (fallback)
- Confidence scoring
- Multi-label support

**Tests**: `tests/query_type_classifier.test.ts`

#### Day 2: Router Implementation
**File**: `src/retrieve/query_router.ts`

**Features**:
- Routing decision logic
- Strategy execution
- Performance monitoring
- Fallback handling

**Tests**: `tests/query_router.test.ts`

#### Day 3: Integration & Benchmarking
- Integrate with main retriever
- Add configuration options
- Performance benchmarks
- Documentation

---

## 📊 Testing Strategy

### Unit Tests
- Each component has comprehensive unit tests
- Edge cases covered
- Error handling tested
- Mock external dependencies

### Integration Tests
- End-to-end workflows
- Component interaction
- Real-world scenarios
- Performance benchmarks

### Benchmarking
- Compare against baseline
- Measure latency impact
- Measure accuracy improvement
- Track resource usage

### Test Coverage Target
- Maintain >90% coverage
- All new code fully tested
- Regression tests for existing features

---

## 📈 Success Metrics

### Adaptive Retrieval
- [ ] 15-25% reduction in average retrieval time
- [ ] 10-15% improvement in precision for simple queries
- [ ] 20-30% improvement in recall for complex queries
- [ ] <5% latency overhead for complexity analysis

### Proposition Chunking
- [ ] 10-15% improvement in retrieval precision
- [ ] 5-8% improvement in answer accuracy
- [ ] Better citation granularity
- [ ] Acceptable chunking latency (<2x current)

### Enhanced Contextual Headers
- [ ] 8-12% improvement in context quality
- [ ] Better LLM understanding (qualitative)
- [ ] Improved citation accuracy
- [ ] Minimal latency impact

### Query Routing
- [ ] 10-15% reduction in average latency
- [ ] 5-10% improvement in overall accuracy
- [ ] Better resource utilization
- [ ] <50ms routing overhead

---

## 🚀 Implementation Timeline

### Week 1
**Days 1-2**: Adaptive Retrieval (Complexity Analyzer + Strategy Selector)
**Days 3-4**: Adaptive Retrieval (Integration + Testing)
**Day 5**: Enhanced Contextual Headers

### Week 2
**Days 1-2**: Proposition Chunking (Extractor + Chunker)
**Days 3-4**: Proposition Chunking (Integration + Benchmarking)
**Days 5-7**: Query Routing (Classifier + Router + Integration)

### Week 3 (Buffer)
- Final testing
- Documentation
- Performance optimization
- Bug fixes

---

## 📚 Documentation Requirements

### For Each Feature
1. **API Documentation**
   - JSDoc comments for all public APIs
   - Type definitions
   - Parameter descriptions
   - Return value descriptions
   - Example usage

2. **Usage Guide**
   - Quick start example
   - Configuration options
   - Best practices
   - Common pitfalls

3. **Architecture Documentation**
   - Component diagram
   - Data flow
   - Integration points
   - Performance considerations

4. **Benchmarks**
   - Performance metrics
   - Comparison with baseline
   - Resource usage
   - Scalability analysis

---

## 🔧 Configuration

### New Configuration Options
```typescript
// src/utils/config.ts

export interface RAGConfig {
  // Existing config...

  // Adaptive Retrieval
  adaptiveRetrieval: {
    enabled: boolean;
    complexityThresholds: {
      simple: number;
      moderate: number;
      complex: number;
    };
    strategyOverrides?: Partial<AdaptiveRetrievalStrategy>;
  };

  // Proposition Chunking
  propositionChunking: {
    enabled: boolean;
    model: string;
    maxPropositionsPerChunk: number;
    minPropositionLength: number;
    preserveContext: boolean;
  };

  // Enhanced Headers
  contextualHeaders: {
    enabled: boolean;
    includeSummary: boolean;
    includeKeyEntities: boolean;
    includeTopic: boolean;
    includeTimestamp: boolean;
  };

  // Query Routing
  queryRouting: {
    enabled: boolean;
    useMLClassifier: boolean; // vs rule-based
    routingRules?: Record<QueryType, Partial<RoutingDecision>>;
  };
}
```

---

## ⚠️ Risks & Mitigation

### Risk 1: LLM API Costs
**Impact**: High
**Probability**: Medium
**Mitigation**:
- Cache LLM results aggressively
- Use smaller models where possible
- Batch API calls
- Implement rate limiting

### Risk 2: Latency Increase
**Impact**: Medium
**Probability**: Medium
**Mitigation**:
- Optimize critical paths
- Parallel processing where possible
- Caching strategies
- Async operations

### Risk 3: Complexity Overhead
**Impact**: Low
**Probability**: Low
**Mitigation**:
- Keep interfaces simple
- Good documentation
- Sensible defaults
- Easy opt-out

### Risk 4: Integration Issues
**Impact**: Medium
**Probability**: Low
**Mitigation**:
- Comprehensive integration tests
- Backward compatibility
- Feature flags
- Gradual rollout

---

## ✅ Definition of Done

### For Each Feature
- [ ] Implementation complete
- [ ] Unit tests written and passing
- [ ] Integration tests written and passing
- [ ] Performance benchmarks run
- [ ] Documentation written
- [ ] Code reviewed
- [ ] No TypeScript errors
- [ ] No security vulnerabilities
- [ ] Meets success metrics
- [ ] CHANGELOG updated

---

**Status**: Plan Complete ✅
**Ready to Start**: ✅ YES
**Estimated Completion**: 2 weeks
**Confidence**: 🟢 HIGH


