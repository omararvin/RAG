/**
 * Vector Store - Manages Qdrant vector database operations
 * Handles collection creation, indexing, and search
 */

import { QdrantClient } from '@qdrant/js-client-rest';
import type { Chunk, VectorSearchOptions, SearchResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';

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
        logger.info(`Creating collection: ${this.collectionName}`);
        
        await this.client.createCollection(this.collectionName, {
          vectors: {
            size: 1024, // jina-embeddings-v3 dimension
            distance: 'Cosine',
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

        logger.info(`Collection created: ${this.collectionName}`);
      } else {
        logger.info(`Collection already exists: ${this.collectionName}`);
      }
    } catch (error) {
      logger.error('Error initializing vector store:', error);
      throw error;
    }
  }

  /**
   * Index chunks in the vector store
   */
  async indexChunks(chunks: Chunk[]): Promise<void> {
    try {
      logger.info(`Indexing ${chunks.length} chunks`);

      // Prepare points for Qdrant
      const points = chunks.map(chunk => ({
        id: chunk.id,
        vector: chunk.embedding!,
        payload: {
          text: chunk.text,
          metadata: chunk.metadata,
        },
      }));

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

      logger.info(`Successfully indexed ${chunks.length} chunks`);
    } catch (error) {
      logger.error('Error indexing chunks:', error);
      throw error;
    }
  }

  /**
   * Search for similar vectors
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
      throw error;
    }
  }

  /**
   * Build Qdrant filter from options
   */
  private buildFilter(filter: Record<string, any>): any {
    const conditions: any[] = [];

    if (filter.sourceTypes && Array.isArray(filter.sourceTypes)) {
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

    if (filter.specificSources && Array.isArray(filter.specificSources)) {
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
      throw error;
    }
  }

  /**
   * Get collection statistics
   */
  async getStats(): Promise<any> {
    try {
      const info = await this.client.getCollection(this.collectionName);
      return {
        pointsCount: info.points_count,
        segmentsCount: info.segments_count,
        status: info.status,
      };
    } catch (error) {
      logger.error('Error getting collection stats:', error);
      throw error;
    }
  }
}

