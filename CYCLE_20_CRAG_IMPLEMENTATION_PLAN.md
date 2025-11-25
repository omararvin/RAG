# Cycle 20: Corrective RAG (CRAG) Implementation Plan

**Feature**: Corrective Retrieval-Augmented Generation  
**Priority**: CRITICAL ⭐⭐⭐⭐⭐  
**Timeline**: 2-3 days  
**Expected Impact**: 15-20% improvement in answer accuracy  
**Reference**: [CRAG Paper](https://arxiv.org/abs/2401.15884)

---

## 🎯 Overview

### What is CRAG?

Corrective RAG improves the robustness of RAG systems by:
1. **Evaluating** the quality of retrieved documents
2. **Correcting** poor retrievals with web search
3. **Optimizing** knowledge utilization from retrieved docs

### Key Components

1. **Retrieval Evaluator**: Assesses quality of retrieved documents
2. **Web Search Fallback**: Searches web when retrieval quality is low
3. **Knowledge Utilization**: Optimizes how retrieved docs are used

### Architecture

```
Query
  ↓
Retrieve Documents (existing retriever)
  ↓
Evaluate Retrieval Quality ← NEW
  ↓
├─ High Quality → Use Retrieved Docs
├─ Medium Quality → Refine + Use Retrieved Docs
└─ Low Quality → Web Search Fallback ← NEW
  ↓
Optimize Knowledge Utilization ← NEW
  ↓
Generate Answer
```

---

## 📋 Implementation Tasks

### Phase 1: Retrieval Evaluator (Day 1)

**File**: `src/retrieve/retrieval_evaluator.ts`

**Features**:
```typescript
export class RetrievalEvaluator {
  /**
   * Evaluate quality of retrieved documents
   * Returns: 'correct' | 'incorrect' | 'ambiguous'
   */
  async evaluateRetrieval(
    query: string,
    documents: SearchResult[]
  ): Promise<RetrievalEvaluation>

  /**
   * Calculate relevance score for each document
   */
  async scoreDocuments(
    query: string,
    documents: SearchResult[]
  ): Promise<DocumentScore[]>

  /**
   * Determine if web search is needed
   */
  needsWebSearch(evaluation: RetrievalEvaluation): boolean
}
```

**Evaluation Criteria**:
- Semantic similarity to query
- Presence of key entities
- Factual consistency
- Coverage of query aspects

**Implementation**:
- Use Claude 3.5 Sonnet for evaluation
- Prompt engineering for quality assessment
- Threshold-based decision making

### Phase 2: Web Search Integration (Day 1-2)

**File**: `src/retrieve/web_search.ts`

**Features**:
```typescript
export class WebSearchProvider {
  /**
   * Search web for additional context
   */
  async search(
    query: string,
    numResults: number = 3
  ): Promise<WebSearchResult[]>

  /**
   * Extract and clean web content
   */
  async extractContent(
    url: string
  ): Promise<string>

  /**
   * Convert web results to SearchResult format
   */
  convertToSearchResults(
    webResults: WebSearchResult[]
  ): SearchResult[]
}
```

**Integration Options**:
1. **Jina AI Search API** (Recommended)
   - Already have Jina AI integration
   - Simple API, good results
   - Cost-effective

2. **Google Custom Search**
   - High quality results
   - Requires API key

3. **DuckDuckGo**
   - Free, no API key
   - Lower quality

**Recommendation**: Use Jina AI Search API

### Phase 3: Knowledge Utilization Optimizer (Day 2)

**File**: `src/retrieve/knowledge_optimizer.ts`

**Features**:
```typescript
export class KnowledgeOptimizer {
  /**
   * Decompose documents into knowledge strips
   */
  decomposeDocuments(
    documents: SearchResult[]
  ): KnowledgeStrip[]

  /**
   * Filter irrelevant knowledge strips
   */
  filterStrips(
    query: string,
    strips: KnowledgeStrip[]
  ): KnowledgeStrip[]

  /**
   * Recompose filtered strips into optimized context
   */
  recomposeContext(
    strips: KnowledgeStrip[]
  ): string
}
```

**Knowledge Strip**:
- Sentence-level granularity
- Relevance score
- Source document reference

### Phase 4: CRAG Integration (Day 2-3)

**File**: `src/retrieve/corrective_rag.ts`

**Main Class**:
```typescript
export class CorrectiveRAG {
  private evaluator: RetrievalEvaluator;
  private webSearch: WebSearchProvider;
  private optimizer: KnowledgeOptimizer;

  /**
   * Perform corrective retrieval
   */
  async retrieve(
    query: string,
    initialResults: SearchResult[]
  ): Promise<CRAGResult>

  /**
   * Decide retrieval action based on evaluation
   */
  private decideAction(
    evaluation: RetrievalEvaluation
  ): 'use' | 'refine' | 'search'

  /**
   * Refine retrieved documents
   */
  private async refineDocuments(
    query: string,
    documents: SearchResult[]
  ): Promise<SearchResult[]>

  /**
   * Perform web search fallback
   */
  private async webSearchFallback(
    query: string
  ): Promise<SearchResult[]>
}
```

**Integration with Retriever**:
```typescript
// In src/retrieve/retriever.ts
export class Retriever {
  private correctiveRAG?: CorrectiveRAG;

  setCorrectiveRAG(enabled: boolean): void {
    if (enabled && !this.correctiveRAG) {
      this.correctiveRAG = new CorrectiveRAG();
    }
  }

  async retrieve(query: string, options?: RetrievalOptions): Promise<SearchResult[]> {
    // ... existing retrieval logic ...

    // Apply CRAG if enabled
    if (this.correctiveRAG) {
      const cragResult = await this.correctiveRAG.retrieve(query, results);
      return cragResult.documents;
    }

    return results;
  }
}
```

---

## 🧪 Testing Strategy

### Unit Tests

**File**: `tests/corrective_rag.test.ts`

**Test Cases**:
1. Retrieval evaluation
   - High quality documents → 'correct'
   - Low quality documents → 'incorrect'
   - Mixed quality → 'ambiguous'

2. Web search fallback
   - Triggered when quality is low
   - Returns relevant results
   - Handles API failures gracefully

3. Knowledge optimization
   - Decomposes documents correctly
   - Filters irrelevant strips
   - Recomposes optimized context

4. End-to-end CRAG
   - Correct retrieval → use docs
   - Incorrect retrieval → web search
   - Ambiguous → refine docs

### Integration Tests

**File**: `tests/crag_integration.test.ts`

**Scenarios**:
1. Query with good initial retrieval
2. Query with poor initial retrieval
3. Query requiring web search
4. Query with mixed quality results

---

## 📊 Expected Outcomes

### Performance Improvements
- **Answer Accuracy**: +15-20%
- **Robustness**: +25% (handling poor retrievals)
- **User Satisfaction**: +10-15%

### Cost Considerations
- Additional LLM calls for evaluation
- Web search API costs (if applicable)
- Offset by better accuracy and fewer retries

### Metrics to Track
- Retrieval evaluation distribution (correct/incorrect/ambiguous)
- Web search trigger rate
- Answer quality before/after CRAG
- Latency impact

---

## 🚀 Implementation Checklist

### Day 1
- [ ] Create `RetrievalEvaluator` class
- [ ] Implement document scoring
- [ ] Create `WebSearchProvider` class
- [ ] Integrate Jina AI Search API
- [ ] Write unit tests for evaluator
- [ ] Write unit tests for web search

### Day 2
- [ ] Create `KnowledgeOptimizer` class
- [ ] Implement knowledge strip decomposition
- [ ] Implement strip filtering
- [ ] Create `CorrectiveRAG` main class
- [ ] Integrate with existing retriever
- [ ] Write unit tests for optimizer

### Day 3
- [ ] Write integration tests
- [ ] Add configuration options
- [ ] Update documentation
- [ ] Update CHANGELOG
- [ ] Performance benchmarking
- [ ] Code review and refinement

---

## 📝 Configuration

### Environment Variables
```bash
# Optional: Web search provider
WEB_SEARCH_PROVIDER=jina  # or 'google', 'duckduckgo'
WEB_SEARCH_API_KEY=xxx    # if using Google

# CRAG settings
CRAG_ENABLED=true
CRAG_QUALITY_THRESHOLD=0.7
CRAG_WEB_SEARCH_RESULTS=3
```

### Usage Example
```typescript
import { rag } from './src/index.js';

await rag.initialize();

// Enable CRAG
rag.retriever.setCorrectiveRAG(true);

// Now retrieval automatically uses CRAG
const response = await rag.answer('What is quantum computing?');
```

---

## 🔗 References

1. [CRAG Paper](https://arxiv.org/abs/2401.15884)
2. [Jina AI Search API](https://jina.ai/search)
3. [RAG Survey](https://arxiv.org/abs/2312.10997)

---

**Status**: Ready to implement  
**Next Action**: Create `RetrievalEvaluator` class

