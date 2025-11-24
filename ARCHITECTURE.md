# Architecture Documentation

## System Overview

The Multi-Modal RAG system is designed as a modular, production-ready pipeline for ingesting, processing, and querying multi-modal content (PDFs, videos, web pages).

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         INPUT LAYER                              │
├─────────────────────────────────────────────────────────────────┤
│  PDF Files  │  Video Files  │  Web URLs  │  User Queries        │
└──────┬──────┴───────┬───────┴─────┬──────┴──────────┬───────────┘
       │              │             │                 │
       ▼              ▼             ▼                 │
┌─────────────────────────────────────────────────────┐            │
│            INGESTION LAYER                          │            │
├─────────────────────────────────────────────────────┤            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────┐  │            │
│  │ PDF Processor│  │Video Processor│  │Web Scraper│ │            │
│  │              │  │              │  │          │  │            │
│  │ • PyMuPDF    │  │ • Whisper    │  │ • Jina   │  │            │
│  │ • Semantic   │  │ • FFmpeg     │  │   Reader │  │            │
│  │   Chunking   │  │ • Claude 3.5 │  │ • Cheerio│  │            │
│  │ • Metadata   │  │ • Timestamps │  │ • Metadata│ │            │
│  └──────┬───────┘  └──────┬───────┘  └─────┬────┘  │            │
│         │                 │                │       │            │
│         └─────────────────┴────────────────┘       │            │
│                           │                        │            │
│                           ▼                        │            │
│                    ┌─────────────┐                 │            │
│                    │   Chunks    │                 │            │
│                    │  (Text +    │                 │            │
│                    │  Metadata)  │                 │            │
│                    └──────┬──────┘                 │            │
└───────────────────────────┼────────────────────────┘            │
                            │                                     │
                            ▼                                     │
┌─────────────────────────────────────────────────────────────────┤
│            EMBEDDING LAYER                                      │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Jina Embeddings v3                          │   │
│  │  • 1024-dimensional vectors                              │   │
│  │  • 8192 token context                                    │   │
│  │  • Batch processing (32 chunks)                          │   │
│  │  • Caching for performance                               │   │
│  └────────────────────────┬─────────────────────────────────┘   │
│                           │                                     │
│                           ▼                                     │
│                    ┌─────────────┐                              │
│                    │  Embeddings │                              │
│                    │  (Vectors)  │                              │
│                    └──────┬──────┘                              │
└───────────────────────────┼─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│            STORAGE LAYER                                        │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                  Qdrant Vector Database                  │   │
│  │  • Cosine similarity search                              │   │
│  │  • Metadata filtering                                    │   │
│  │  • Indexed by source type, date, etc.                    │   │
│  │  • Scalable to billions of vectors                       │   │
│  └──────────────────────────────────────────────────────────┘   │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                            │ ◄───────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│            RETRIEVAL LAYER                                      │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Hybrid Retrieval Pipeline                   │   │
│  │                                                           │   │
│  │  1. Query Embedding (Jina v3)                            │   │
│  │  2. Vector Search (Qdrant, top-15)                       │   │
│  │  3. BM25 Keyword Search (optional)                       │   │
│  │  4. Reranking (Jina Reranker v3, top-5)                  │   │
│  │  5. Metadata Filtering                                   │   │
│  └────────────────────────┬─────────────────────────────────┘   │
│                           │                                     │
│                           ▼                                     │
│                    ┌─────────────┐                              │
│                    │  Top-K      │                              │
│                    │  Results    │                              │
│                    └──────┬──────┘                              │
└───────────────────────────┼─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│            GENERATION LAYER                                     │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Claude 3.5 Sonnet                           │   │
│  │  • 200K context window                                   │   │
│  │  • Citation-aware prompting                              │   │
│  │  • Source attribution                                    │   │
│  │  • Hallucination prevention                              │   │
│  └────────────────────────┬─────────────────────────────────┘   │
│                           │                                     │
│                           ▼                                     │
│                    ┌─────────────┐                              │
│                    │  Response   │                              │
│                    │  + Citations│                              │
│                    └──────┬──────┘                              │
└───────────────────────────┼─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                      OUTPUT LAYER                               │
├─────────────────────────────────────────────────────────────────┤
│  • Formatted Answer                                             │
│  • Source Citations (with links/timestamps)                     │
│  • Metadata (latency, sources used)                             │
└─────────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. Ingestion Layer

**PDF Processor**
- Library: pdf-parse
- Chunking: 512-1024 tokens with 128-token overlap
- Metadata: Title, author, page numbers, file path
- Error Handling: OCR fallback for scanned PDFs

**Video Processor**
- Transcription: faster-whisper (large-v3 model)
- Frame Extraction: FFmpeg (every 5 seconds)
- Visual Description: Claude 3.5 Sonnet
- Chunking: 30-60 second segments with transcript + visual context

**Web Scraper**
- Primary: Jina AI Reader API (converts to markdown)
- Fallback: Cheerio + Readability
- Chunking: Paragraph-based with heading context
- Metadata: URL, title, author, publish date, domain

### 2. Embedding Layer

**Jina Embeddings v3**
- Dimension: 1024 (with Matryoshka truncation)
- Context: 8192 tokens
- Batch Size: 32 chunks
- Caching: In-memory cache for repeated texts
- Rate Limiting: 100ms delay between batches

### 3. Storage Layer

**Qdrant Vector Database**
- Distance Metric: Cosine similarity
- Indexing: Payload indexes on sourceType, createdAt
- Schema: Vector + payload (text, metadata)
- Scalability: Handles billions of vectors

### 4. Retrieval Layer

**Hybrid Search Pipeline**
1. Query embedding generation
2. Vector similarity search (top-15)
3. Optional BM25 keyword search
4. Reranking with Jina Reranker v3 (top-5)
5. Metadata filtering (source type, date range)

### 5. Generation Layer

**Claude 3.5 Sonnet**
- Context Window: 200K tokens
- Temperature: 0.1 (factual responses)
- Max Tokens: 4096
- Prompt Engineering: Citation-aware, hallucination prevention

## Data Flow

### Ingestion Flow
```
Resource → Processor → Chunks → Embedder → Vector Store
```

### Query Flow
```
Question → Embedder → Retriever → Reranker → Generator → Response
```

## Performance Characteristics

- **Ingestion**: ~100 documents/hour
- **Embedding**: ~1000 chunks/minute
- **Retrieval**: <500ms (p95)
- **Generation**: <2s (p95)
- **End-to-End**: <3s (p95)

## Scalability

- **Horizontal**: Multiple instances with shared vector DB
- **Vertical**: Increase batch sizes, concurrent requests
- **Caching**: Embedding cache, query cache
- **Database**: Qdrant Cloud for auto-scaling

## Security

- API keys stored in environment variables
- No data persistence in logs
- Rate limiting on all external APIs
- Input validation and sanitization

