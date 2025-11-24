# Deployment Guide

This guide covers deploying the Multi-Modal RAG system to production environments.

## Prerequisites

- Node.js 20+ runtime
- Python 3.9+ runtime
- FFmpeg installed
- Qdrant vector database (self-hosted or cloud)
- API keys for Jina AI and Anthropic

## Deployment Options

### Option 1: Docker Deployment

1. **Create Dockerfile**

```dockerfile
FROM node:20-alpine

# Install Python and FFmpeg
RUN apk add --no-cache python3 py3-pip ffmpeg

# Install Python dependencies
RUN pip3 install faster-whisper

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install Node dependencies
RUN npm ci --only=production

# Copy source code
COPY src ./src
COPY scripts ./scripts

# Build TypeScript
RUN npm run build

# Create data directories
RUN mkdir -p data/raw data/processed data/embeddings

# Expose port (if running API server)
EXPOSE 3000

# Start command
CMD ["node", "dist/index.js"]
```

2. **Create docker-compose.yml**

```yaml
version: '3.8'

services:
  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
    volumes:
      - qdrant_data:/qdrant/storage

  rag-system:
    build: .
    environment:
      - JINA_API_KEY=${JINA_API_KEY}
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - QDRANT_URL=http://qdrant:6333
    volumes:
      - ./data:/app/data
    depends_on:
      - qdrant

volumes:
  qdrant_data:
```

3. **Deploy**

```bash
docker-compose up -d
```

### Option 2: Kubernetes Deployment

1. **Create ConfigMap for environment variables**

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: rag-config
data:
  QDRANT_URL: "http://qdrant-service:6333"
  EMBEDDING_MODEL: "jina-embeddings-v3"
  RERANKER_MODEL: "jina-reranker-v3"
```

2. **Create Secret for API keys**

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: rag-secrets
type: Opaque
stringData:
  JINA_API_KEY: "your-jina-api-key"
  ANTHROPIC_API_KEY: "your-anthropic-api-key"
```

3. **Create Deployment**

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rag-system
spec:
  replicas: 3
  selector:
    matchLabels:
      app: rag-system
  template:
    metadata:
      labels:
        app: rag-system
    spec:
      containers:
      - name: rag-system
        image: your-registry/rag-system:latest
        envFrom:
        - configMapRef:
            name: rag-config
        - secretRef:
            name: rag-secrets
        volumeMounts:
        - name: data
          mountPath: /app/data
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: rag-data-pvc
```

### Option 3: Cloud Platform Deployment

#### AWS

1. **Use ECS Fargate for containerized deployment**
2. **Use Amazon OpenSearch for vector storage** (alternative to Qdrant)
3. **Use S3 for data storage**
4. **Use Secrets Manager for API keys**

#### Google Cloud

1. **Use Cloud Run for serverless deployment**
2. **Use Vertex AI Matching Engine for vector storage**
3. **Use Cloud Storage for data**
4. **Use Secret Manager for API keys**

#### Azure

1. **Use Azure Container Instances**
2. **Use Azure Cognitive Search for vector storage**
3. **Use Blob Storage for data**
4. **Use Key Vault for API keys**

## Production Considerations

### 1. Scaling

- **Horizontal Scaling**: Run multiple instances behind a load balancer
- **Vector Database**: Use Qdrant Cloud or managed alternatives for auto-scaling
- **Caching**: Implement Redis for embedding cache across instances

### 2. Monitoring

```typescript
// Add monitoring middleware
import { logger } from './utils/logger.js';

// Log all operations
logger.info('Operation started', { operation: 'ingest', resource: 'doc.pdf' });

// Track metrics
const metrics = {
  ingestionsPerHour: 0,
  queriesPerMinute: 0,
  averageLatency: 0,
};
```

### 3. Error Handling

- Implement retry logic with exponential backoff
- Set up error alerting (e.g., Sentry, DataDog)
- Log all errors with context

### 4. Security

- **API Keys**: Store in environment variables or secrets manager
- **Rate Limiting**: Implement rate limiting for API endpoints
- **Input Validation**: Validate all user inputs
- **CORS**: Configure CORS for web access

### 5. Performance Optimization

- **Batch Processing**: Process multiple documents in parallel
- **Caching**: Cache embeddings and search results
- **Connection Pooling**: Use connection pools for database
- **CDN**: Use CDN for static assets

## Health Checks

```typescript
// Add health check endpoint
export async function healthCheck() {
  try {
    // Check Qdrant connection
    await vectorStore.getStats();
    
    // Check API keys
    if (!config.jina.apiKey || !config.anthropic.apiKey) {
      throw new Error('Missing API keys');
    }
    
    return { status: 'healthy' };
  } catch (error) {
    return { status: 'unhealthy', error: error.message };
  }
}
```

## Backup and Recovery

1. **Vector Database**: Regular backups of Qdrant data
2. **Source Files**: Backup raw data directory
3. **Configuration**: Version control for config files

## Cost Optimization

- **Jina AI**: Monitor token usage, use caching
- **Anthropic**: Optimize prompt length, use caching
- **Qdrant**: Use appropriate instance size
- **Storage**: Implement data retention policies

## Troubleshooting

See [README.md](./README.md) for common issues and solutions.

