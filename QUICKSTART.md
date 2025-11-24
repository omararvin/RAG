# Quick Start Guide

Get the Multi-Modal RAG system up and running in 10 minutes.

## Prerequisites

- Node.js 20+ installed
- Python 3.9+ installed
- Docker installed (for Qdrant)

## Step 1: Install Dependencies

```bash
# Install Node.js dependencies
npm install

# Install Python dependencies
pip install faster-whisper

# Install FFmpeg (macOS)
brew install ffmpeg

# Or Ubuntu/Debian
# sudo apt-get install ffmpeg
```

## Step 2: Start Qdrant

```bash
# Using Docker
docker run -d -p 6333:6333 qdrant/qdrant
```

## Step 3: Configure API Keys

```bash
# Copy environment template
cp .env.example .env

# Edit .env and add your API keys
# Get Jina AI key from: https://jina.ai/
# Get Anthropic key from: https://console.anthropic.com/
```

Your `.env` should look like:
```env
JINA_API_KEY=jina_xxxxxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxx
QDRANT_URL=http://localhost:6333
```

## Step 4: Build the Project

```bash
npm run build
```

## Step 5: Test the System

### Ingest a Sample PDF

```bash
# Download a sample PDF
curl -o data/raw/sample.pdf https://arxiv.org/pdf/2005.11401.pdf

# Ingest it
npm run ingest data/raw/sample.pdf pdf
```

### Ask a Question

```bash
npm run answer "What is the main contribution of this paper?"
```

### Search the Knowledge Base

```bash
npm run search "transformer architecture" 5
```

## Step 6: Ingest More Content

### Ingest a Web Article

```bash
npm run ingest https://en.wikipedia.org/wiki/Artificial_intelligence web
```

### Ingest a Video (if you have one)

```bash
npm run ingest data/raw/lecture.mp4 video
```

## Common Commands

```bash
# Development mode (auto-reload)
npm run dev

# Run tests
npm test

# Run tests with UI
npm run test:ui

# Check system status
npm run answer "test" # If it works, system is healthy
```

## Troubleshooting

### "Missing API key" error
- Make sure you've created `.env` file
- Check that API keys are valid
- Restart the terminal after setting environment variables

### "Cannot connect to Qdrant" error
- Make sure Qdrant is running: `docker ps`
- Check the URL in `.env` matches your Qdrant instance
- Try: `curl http://localhost:6333/collections`

### "faster-whisper not found" error
- Install Python package: `pip install faster-whisper`
- Make sure Python 3.9+ is in your PATH

### "FFmpeg not found" error
- Install FFmpeg: `brew install ffmpeg` (macOS)
- Or: `sudo apt-get install ffmpeg` (Ubuntu)

## Next Steps

1. **Read the full documentation**: [README.md](./README.md)
2. **Understand the architecture**: [ARCHITECTURE.md](./ARCHITECTURE.md)
3. **Deploy to production**: [DEPLOYMENT.md](./DEPLOYMENT.md)
4. **Review research findings**: [RESEARCH_FINDINGS.md](./RESEARCH_FINDINGS.md)

## Example Workflow

```bash
# 1. Ingest multiple PDFs
for file in data/raw/*.pdf; do
  npm run ingest "$file" pdf
done

# 2. Ingest web articles
npm run ingest https://example.com/article1 web
npm run ingest https://example.com/article2 web

# 3. Ask questions
npm run answer "What are the main themes across all documents?"
npm run answer "Compare the approaches discussed in the papers"

# 4. Search for specific topics
npm run search "machine learning" 10
npm run search "neural networks" 5 pdf
```

## Using with Auggie CLI

```bash
# Install Auggie (if not already installed)
npm install -g @augmentcode/auggie

# Use Auggie to orchestrate tasks
auggie --quiet --print "Ingest all PDFs in ./books directory"
auggie --quiet --print "What are the key findings in the research papers?"
auggie --quiet --print "Summarize the main topics across all sources"
```

## Performance Tips

1. **Batch ingestion**: Process multiple files at once
2. **Use caching**: Embeddings are cached automatically
3. **Optimize chunk sizes**: Adjust in `.env` based on your content
4. **Monitor usage**: Check Jina AI and Anthropic dashboards for token usage

## Getting Help

- Check [README.md](./README.md) for detailed documentation
- Review [ARCHITECTURE.md](./ARCHITECTURE.md) for system design
- See [DEPLOYMENT.md](./DEPLOYMENT.md) for production setup
- Read [IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md) for technical details

## Success Indicators

✅ Qdrant is running and accessible
✅ API keys are configured correctly
✅ Sample PDF ingested successfully
✅ Questions return relevant answers with citations
✅ Search returns relevant results

You're ready to build your knowledge base! 🚀

