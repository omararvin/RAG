# Multi-Modal RAG System

A production-ready Retrieval-Augmented Generation (RAG) system that ingests and processes three resource types—PDF documents, video files, and web URLs—then answers user questions by retrieving semantically relevant content and generating accurate, cited responses.

## Features

- **Multi-Modal Ingestion**: Process PDFs, videos, and web content
- **Advanced Chunking**: Semantic chunking optimized for each modality
- **Hybrid Retrieval**: Vector search + BM25 + reranking for maximum precision
- **Citation Support**: Automatic citation generation with source tracking
- **Auggie CLI Integration**: Tool-based orchestration for automation
- **Production-Ready**: Error handling, logging, caching, and rate limiting
- **⚡ Powered by Modern Tools**: Bun for JavaScript/TypeScript and uv for Python - both blazing fast!

## Architecture

### Technology Stack

- **PDF Processing**: pdf-parse for text extraction
- **Video Processing**: faster-whisper for transcription, FFmpeg for frame extraction, Claude 3.5 Sonnet for visual descriptions
- **Web Scraping**: Jina AI Reader API with Cheerio fallback
- **Embeddings**: Jina AI embeddings-v3 (1024-dim, 8192 context)
- **Reranking**: Jina AI reranker-v3 (SOTA multilingual)
- **Vector Database**: Qdrant (open-source, high performance)
- **LLM**: Claude 3.5 Sonnet (200K context, superior citations)
- **Orchestration**: TypeScript + Auggie CLI

### System Flow

```
1. Ingestion → 2. Chunking → 3. Embedding → 4. Vector Storage
                                                      ↓
5. Answer ← 6. Generation ← 7. Reranking ← 8. Retrieval
```

## Installation

### Prerequisites

1. **Bun** (v1.0+) - Fast JavaScript runtime and package manager
2. **uv** (latest) - Fast Python package manager for virtual environments
3. **Python** (v3.9+) - Managed automatically by uv
4. **FFmpeg** for video processing
5. **Qdrant** vector database

### Setup Steps

1. **Clone the repository**
```bash
git clone <repository-url>
cd rag
```

2. **Install Bun** (if not already installed)
```bash
# macOS/Linux
curl -fsSL https://bun.sh/install | bash

# Windows
powershell -c "irm bun.sh/install.ps1 | iex"

# Or visit https://bun.sh for other installation methods
```

3. **Install dependencies**
```bash
bun install
```

4. **Install uv** (Python package manager - if not already installed)
```bash
# macOS/Linux
curl -LsSL https://astral.sh/uv/install.sh | sh

# Windows
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"

# Or via Homebrew
brew install uv

# Or via pip (not recommended)
pip install uv
```

5. **Set up Python virtual environment and install dependencies**
```bash
# This creates a virtual environment and installs Python dependencies
uv sync
```

6. **Install FFmpeg**
```bash
# macOS
brew install ffmpeg

# Ubuntu/Debian
sudo apt-get install ffmpeg

# Windows
# Download from https://ffmpeg.org/download.html
```

7. **Start Qdrant**
```bash
# Using Docker
docker run -p 6333:6333 qdrant/qdrant

# Or download from https://qdrant.tech/documentation/quick-start/
```

8. **Configure environment variables**
```bash
cp .env.example .env
# Edit .env with your API keys
```

Required API keys:
- `JINA_API_KEY`: Get from https://jina.ai/
- `ANTHROPIC_API_KEY`: Get from https://console.anthropic.com/
- `QDRANT_URL`: Default is `http://localhost:6333`

9. **Build the project**
```bash
bun run build
```

## Usage

### 1. Ingest Resources

**Ingest a PDF:**
```bash
bun run ingest ./data/raw/document.pdf pdf
```

**Ingest a video:**
```bash
bun run ingest ./data/raw/lecture.mp4 video
```

**Ingest a web article:**
```bash
bun run ingest https://example.com/article web
```

### 2. Search Knowledge Base

```bash
bun run search "What is RAG?" 10 pdf,web
```

### 3. Answer Questions

```bash
bun run answer "Explain the benefits of RAG systems"
```

### 4. Using Auggie CLI

```bash
# Ingest multiple PDFs
auggie --quiet --print "Ingest all PDFs in ./books directory"

# Answer questions
auggie --quiet --print "What are the key findings in the research papers?"
```

## Project Structure

```
rag/
├── src/
│   ├── ingest/           # Resource processors
│   │   ├── pdf_processor.ts
│   │   ├── video_processor.ts
│   │   └── web_scraper.ts
│   ├── embed/            # Embedding and vector storage
│   │   ├── embedder.ts
│   │   └── vector_store.ts
│   ├── retrieve/         # Retrieval and reranking
│   │   └── retriever.ts
│   ├── generate/         # Response generation
│   │   └── generator.ts
│   ├── tools/            # Auggie CLI tools
│   │   ├── ingest_tool.ts
│   │   ├── search_tool.ts
│   │   └── answer_tool.ts
│   ├── types/            # TypeScript types
│   │   └── index.ts
│   ├── utils/            # Utilities
│   │   ├── config.ts
│   │   ├── logger.ts
│   │   └── helpers.ts
│   └── index.ts          # Main RAG orchestrator
├── scripts/              # Helper scripts
│   └── transcribe_video.py
├── data/                 # Data directories
│   ├── raw/             # Original files
│   ├── processed/       # Extracted text
│   └── embeddings/      # Vector DB data
├── tests/               # Test files
├── .auggie/             # Auggie configuration
│   └── config.json
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## Quick Reference: Package Manager Commands

### Bun (JavaScript/TypeScript)

| Task | Command |
|------|---------|
| Install dependencies | `bun install` |
| Add a package | `bun add <package>` |
| Add dev dependency | `bun add -d <package>` |
| Remove a package | `bun remove <package>` |
| Run dev server | `bun dev` |
| Build project | `bun run build` |
| Run tests | `bun test` |
| Run tests in watch mode | `bun test --watch` |
| Update dependencies | `bun update` |
| Check outdated packages | `bun outdated` |

### uv (Python)

| Task | Command |
|------|---------|
| Create virtual environment | `uv venv` |
| Install dependencies | `uv sync` |
| Add a package | `uv add <package>` |
| Add dev dependency | `uv add --dev <package>` |
| Remove a package | `uv remove <package>` |
| Run Python script | `uv run python script.py` |
| Run command in venv | `uv run <command>` |
| Update dependencies | `uv lock --upgrade` |
| List installed packages | `uv pip list` |
| Export to requirements.txt | `uv export -o requirements.txt` |

## Configuration

Edit `.env` to customize:

- **Chunking**: `PDF_CHUNK_SIZE`, `VIDEO_CHUNK_DURATION`, `WEB_CHUNK_SIZE`
- **Retrieval**: `RERANKER_TOP_N`
- **Generation**: `LLM_MAX_TOKENS`, `LLM_TEMPERATURE`
- **Processing**: `BATCH_SIZE`, `MAX_CONCURRENT_REQUESTS`

## API Reference

### MultiModalRAG Class

```typescript
import { rag } from './src/index.js';

// Initialize
await rag.initialize();

// Ingest
await rag.ingest('./document.pdf', 'pdf');

// Answer
const response = await rag.answer('What is RAG?');
console.log(response.answer);
console.log(response.citations);
```

## Performance Targets

- **Retrieval Precision@5**: > 80%
- **Answer Accuracy**: > 85%
- **Citation Correctness**: > 90%
- **Query Latency (p95)**: < 3 seconds
- **Ingestion Throughput**: > 100 documents/hour

## Troubleshooting

See [RESEARCH_FINDINGS.md](./RESEARCH_FINDINGS.md) for detailed architecture decisions and implementation notes.

## License

MIT
