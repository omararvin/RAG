#!/usr/bin/env node
/**
 * Auggie CLI Tool: Search Knowledge Base
 * Searches the knowledge base for relevant information
 */

import { rag } from '../index.js';
import type { SourceType } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface SearchArgs {
  query: string;
  top_k?: number;
  source_types?: SourceType[];
}

async function main() {
  try {
    // Parse command line arguments
    const args = parseArgs();

    logger.info(`Searching for: "${args.query}"`);

    // Initialize RAG system
    await rag.initialize();

    // Search knowledge base
    const results = await rag.search(args.query, {
      topK: args.top_k || 5,
      sourceTypes: args.source_types,
    });

    // Format results
    const formattedResults = results.map((result, index) => ({
      rank: index + 1,
      score: result.score,
      source: {
        type: result.chunk.metadata.sourceType,
        title: result.chunk.metadata.title,
        id: result.chunk.metadata.sourceId,
      },
      text: result.chunk.text.substring(0, 200) + '...',
    }));

    // Output results as JSON
    console.log(JSON.stringify({
      query: args.query,
      resultsCount: results.length,
      results: formattedResults,
    }, null, 2));

    process.exit(0);
  } catch (error) {
    logger.error('Search failed:', error);
    console.error(JSON.stringify({
      error: (error as Error).message,
    }, null, 2));
    process.exit(1);
  }
}

function parseArgs(): SearchArgs {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error('Usage: search_tool.ts <query> [top_k] [source_types]');
    console.error('Example: search_tool.ts "What is RAG?" 10 pdf,web');
    process.exit(1);
  }

  const [query, top_k, source_types] = args;

  return {
    query,
    top_k: top_k ? parseInt(top_k, 10) : undefined,
    source_types: source_types ? source_types.split(',') as SourceType[] : undefined,
  };
}

main();

