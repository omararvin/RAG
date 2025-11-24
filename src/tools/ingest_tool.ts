#!/usr/bin/env node
/**
 * Auggie CLI Tool: Ingest Resource
 * Ingests a PDF, video, or web URL into the RAG system
 */

import { rag } from '../index.js';
import type { SourceType } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface IngestArgs {
  resource_path: string;
  resource_type: SourceType;
}

async function main() {
  try {
    // Parse command line arguments
    const args = parseArgs();

    logger.info(`Starting ingestion: ${args.resource_type} - ${args.resource_path}`);

    // Initialize RAG system
    await rag.initialize();

    // Ingest resource
    const result = await rag.ingest(args.resource_path, args.resource_type);

    // Output result as JSON
    console.log(JSON.stringify({
      success: result.success,
      sourceId: result.sourceId,
      sourceType: result.sourceType,
      chunksCreated: result.chunksCreated,
      error: result.error,
    }, null, 2));

    process.exit(result.success ? 0 : 1);
  } catch (error) {
    logger.error('Ingestion failed:', error);
    console.error(JSON.stringify({
      success: false,
      error: (error as Error).message,
    }, null, 2));
    process.exit(1);
  }
}

function parseArgs(): IngestArgs {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.error('Usage: ingest_tool.ts <resource_path> <resource_type>');
    console.error('resource_type: pdf | video | web');
    process.exit(1);
  }

  const [resource_path, resource_type] = args;

  if (!['pdf', 'video', 'web'].includes(resource_type)) {
    console.error('Invalid resource_type. Must be: pdf, video, or web');
    process.exit(1);
  }

  return {
    resource_path,
    resource_type: resource_type as SourceType,
  };
}

main();

