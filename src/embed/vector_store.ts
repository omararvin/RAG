/**
 * Vector Store - Manages Qdrant vector database operations
 * Handles collection creation, indexing, and search
 */

import { QdrantClient } from '@qdrant/js-client-rest';
import type {
  Chunk,
  VectorSearchOptions,
  SearchResult,
  VectorSearchFilter,
  QdrantFilter,
  QdrantCondition,
  VectorStoreStats
} from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { VectorStoreError } from '../utils/errors.js';

export class VectorStore {
  private client: QdrantClient;
  private collectionName: string;

  constructor() {
    this.client = new QdrantClient({
      url: config.qdrant.url,
      apiKey: config.qdrant.apiKey,
    });
    this.collectionName = config.qdrant.collectionName;
  }

  /**
   * Initialize the vector store (create collection if it doesn't exist)
   */
  async initialize(): Promise<void> {
    try {
      // Check if collection exists
      const collections = await this.client.getCollections();
      const exists = collections.collections.some(c => c.name === this.collectionName);

      if (!exists) {
        logger.info(`Creating collection with hybrid search support: ${this.collectionName}`);

        await this.client.createCollection(this.collectionName, {
          vectors: {
            size: 1024, // jina-embeddings-v3 dimension
            distance: 'Cosine',
          },
          sparse_vectors: {
            text: {
              // BM25 sparse vector with IDF modifier
              modifier: 'idf',
            },
          },
          optimizers_config: {
            default_segment_number: 2,
          },
          replication_factor: 1,
        });

        // Create payload index for filtering
        await this.client.createPayloadIndex(this.collectionName, {
          field_name: 'metadata.sourceType',
          field_schema: 'keyword',
        });

        await this.client.createPayloadIndex(this.collectionName, {
          field_name: 'metadata.createdAt',
          field_schema: 'datetime',
        });

        logger.info(`Collection created with hybrid search: ${this.collectionName}`);
      } else {
        logger.info(`Collection already exists: ${this.collectionName}`);
      }
    } catch (error) {
      logger.error('Error initializing vector store:', error);
      throw new VectorStoreError(
        'Failed to initialize vector store',
        { collectionName: this.collectionName },
        error as Error
      );
    }
  }

  /**
   * Index chunks in the vector store with both dense and sparse vectors
   */
  async indexChunks(chunks: Chunk[]): Promise<void> {
    try {
      logger.info(`Indexing ${chunks.length} chunks with hybrid vectors`);

      // Prepare points for Qdrant with both dense and sparse vectors
      const points = chunks.map(chunk => {
        const point: any = {
          id: chunk.id,
          vector: {
            '': chunk.embedding!, // Default dense vector
          },
          payload: {
            text: chunk.text,
            metadata: chunk.metadata,
          },
        };

        // Add sparse vector if available
        if (chunk.sparseVector) {
          point.vector.text = chunk.sparseVector;
        }

        return point;
      });

      // Upsert points in batches
      const batchSize = 100;
      for (let i = 0; i < points.length; i += batchSize) {
        const batch = points.slice(i, i + batchSize);

        await this.client.upsert(this.collectionName, {
          wait: true,
          points: batch,
        });

        logger.debug(`Indexed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(points.length / batchSize)}`);
      }

      const withSparse = chunks.filter(c => c.sparseVector).length;
      logger.info(`Successfully indexed ${chunks.length} chunks (${withSparse} with sparse vectors)`);
    } catch (error) {
      logger.error('Error indexing chunks:', error);
      throw new VectorStoreError(
        'Failed to index chunks',
        {
          collectionName: this.collectionName,
          chunkCount: chunks.length
        },
        error as Error
      );
    }
  }

  /**
   * Search for similar vectors (dense only)
   */
  async search(options: VectorSearchOptions): Promise<SearchResult[]> {
    try {
      const { query, topK, filter } = options;

      // Perform vector search
      const searchResult = await this.client.search(this.collectionName, {
        vector: query as unknown as number[], // query should be embedding vector
        limit: topK,
        filter: filter ? this.buildFilter(filter) : undefined,
        with_payload: true,
      });

      // Convert to SearchResult format
      const results: SearchResult[] = searchResult.map(result => ({
        chunk: {
          id: result.id as string,
          text: result.payload?.text as string,
          metadata: result.payload?.metadata as any,
          embedding: result.vector as number[],
        },
        score: result.score,
      }));

      logger.debug(`Found ${results.length} results`);
      return results;
    } catch (error) {
      logger.error('Error searching vector store:', error);
      throw new VectorStoreError(
        'Failed to search vector store',
        {
          collectionName: this.collectionName,
          topK: options.topK
        },
        error as Error
      );
    }
  }

  /**
   * Hybrid search with RRF (Reciprocal Rank Fusion)
   * Combines dense vector search and sparse BM25 search
   */
  async hybridSearch(
    denseQuery: number[],
    sparseQuery: { indices: number[]; values: number[] },
    topK: number = 10,
    filter?: VectorSearchFilter
  ): Promise<SearchResult[]> {
    try {
      logger.debug(`Performing hybrid search with RRF (topK: ${topK})`);

      // Use Qdrant's native query API with prefetch and RRF fusion
      const queryResult = await this.client.query(this.collectionName, {
        prefetch: [
          {
            // Dense vector search
            query: denseQuery,
            using: '', // Default vector name
            limit: topK * 2, // Fetch more for better fusion
          },
          {
            // Sparse BM25 search
            query: sparseQuery,
            using: 'text',
            limit: topK * 2,
          },
        ],
        query: {
          fusion: 'rrf', // Reciprocal Rank Fusion
        },
        limit: topK,
        with_payload: true,
        filter: filter ? this.buildFilter(filter) : undefined,
      });

      // Convert to SearchResult format
      const results: SearchResult[] = queryResult.points.map(result => ({
        chunk: {
          id: result.id as string,
          text: result.payload?.text as string,
          metadata: result.payload?.metadata as any,
          embedding: result.vector as number[] | undefined,
        },
        score: result.score ?? 0,
      }));

      logger.info(`Hybrid search returned ${results.length} results`);
      return results;
    } catch (error) {
      logger.error('Error performing hybrid search:', error);
      throw new VectorStoreError(
        'Failed to perform hybrid search',
        {
          collectionName: this.collectionName,
          topK
        },
        error as Error
      );
    }
  }

  /**
   * Build Qdrant filter from options
   */
  private buildFilter(filter: VectorSearchFilter): QdrantFilter | undefined {
    const conditions: QdrantCondition[] = [];

    if (filter.sourceTypes && filter.sourceTypes.length > 0) {
      conditions.push({
        key: 'metadata.sourceType',
        match: {
          any: filter.sourceTypes,
        },
      });
    }

    if (filter.dateRange) {
      conditions.push({
        key: 'metadata.createdAt',
        range: {
          gte: filter.dateRange.start.toISOString(),
          lte: filter.dateRange.end.toISOString(),
        },
      });
    }

    if (filter.specificSources && filter.specificSources.length > 0) {
      conditions.push({
        key: 'metadata.sourceId',
        match: {
          any: filter.specificSources,
        },
      });
    }

    return conditions.length > 0 ? { must: conditions } : undefined;
  }

  /**
   * Delete chunks by source ID
   */
  async deleteBySourceId(sourceId: string): Promise<void> {
    try {
      await this.client.delete(this.collectionName, {
        filter: {
          must: [
            {
              key: 'metadata.sourceId',
              match: { value: sourceId },
            },
          ],
        },
      });

      logger.info(`Deleted chunks for source: ${sourceId}`);
    } catch (error) {
      logger.error(`Error deleting chunks for source ${sourceId}:`, error);
      throw new VectorStoreError(
        'Failed to delete chunks by source ID',
        {
          collectionName: this.collectionName,
          sourceId
        },
        error as Error
      );
    }
  }

  /**
   * Get collection statistics
   */
  async getStats(): Promise<VectorStoreStats> {
    try {
      const info = await this.client.getCollection(this.collectionName);
      return {
        pointsCount: info.points_count ?? 0,
        segmentsCount: info.segments_count ?? 0,
        status: info.status ?? 'unknown',
      };
    } catch (error) {
      logger.error('Error getting collection stats:', error);
      throw new VectorStoreError(
        'Failed to get collection statistics',
        { collectionName: this.collectionName },
        error as Error
      );
    }
  }
}

