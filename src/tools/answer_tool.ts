#!/usr/bin/env node
/**
 * Auggie CLI Tool: Answer Question
 * Answers a question using RAG
 */

import { rag } from '../index.js';
import type { SourceType } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface AnswerArgs {
  question: string;
  top_k?: number;
  source_types?: SourceType[];
}

async function main() {
  try {
    // Parse command line arguments
    const args = parseArgs();

    logger.info(`Answering question: "${args.question}"`);

    // Initialize RAG system
    await rag.initialize();

    // Answer question
    const response = await rag.answer(
      args.question,
      {
        topK: args.top_k || 5,
        sourceTypes: args.source_types,
      }
    );

    // Format output
    const output = {
      question: args.question,
      answer: response.answer,
      sources: response.sources.map((source, index) => ({
        rank: index + 1,
        type: source.chunk.metadata.sourceType,
        title: source.chunk.metadata.title,
        citation: response.citations.find(c => 
          c.source.sourceId === source.chunk.metadata.sourceId
        )?.formattedCitation,
      })),
      citations: response.citations.map(c => c.formattedCitation),
      metadata: {
        retrievalTimeMs: response.metadata.retrievalTime,
        generationTimeMs: response.metadata.generationTime,
        totalTimeMs: response.metadata.totalTime,
      },
    };

    // Output result as JSON
    console.log(JSON.stringify(output, null, 2));

    process.exit(0);
  } catch (error) {
    logger.error('Answer generation failed:', error);
    console.error(JSON.stringify({
      error: (error as Error).message,
    }, null, 2));
    process.exit(1);
  }
}

function parseArgs(): AnswerArgs {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error('Usage: answer_tool.ts <question> [top_k] [source_types]');
    console.error('Example: answer_tool.ts "What is RAG?" 5 pdf,web');
    process.exit(1);
  }

  const [question, top_k, source_types] = args;

  return {
    question,
    top_k: top_k ? parseInt(top_k, 10) : undefined,
    source_types: source_types ? source_types.split(',') as SourceType[] : undefined,
  };
}

main();

