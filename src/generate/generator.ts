/**
 * Generator - Generates responses using Claude 3.5 Sonnet with citations
 * Supports both streaming and non-streaming responses
 */

import Anthropic from '@anthropic-ai/sdk';
import type { MessageStreamEvent } from '@anthropic-ai/sdk/resources/messages.js';
import type { SearchResult, RAGResponse, Citation, GenerationOptions } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { formatCitation } from '../utils/helpers.js';
import { GenerationError } from '../utils/errors.js';

export class Generator {
  private anthropic: Anthropic;
  private model: string;

  constructor() {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.model = config.anthropic.model;
  }

  /**
   * Generate a response to a question using retrieved context
   */
  async generate(
    question: string,
    searchResults: SearchResult[],
    options: GenerationOptions = {}
  ): Promise<RAGResponse> {
    const startTime = Date.now();

    try {
      logger.info(`Generating response for question: "${question}"`);

      // Build context from search results
      const context = this.buildContext(searchResults);

      // Build prompt
      const prompt = this.buildPrompt(question, context);

      // Generate response
      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: options.maxTokens || 4096,
        temperature: options.temperature || 0.1,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const answer = response.content[0].type === 'text' ? response.content[0].text : '';

      // Extract citations from answer
      const citations = this.extractCitations(answer, searchResults);

      const generationTime = Date.now() - startTime;
      logger.info(`Generated response in ${generationTime}ms`);

      return {
        answer,
        sources: searchResults,
        citations,
        metadata: {
          retrievalTime: 0, // Set by caller
          generationTime,
          totalTime: generationTime,
        },
      };
    } catch (error) {
      logger.error('Error generating response:', error);
      throw new GenerationError(
        'Failed to generate response',
        {
          question,
          searchResultsCount: searchResults.length,
          model: this.model,
        },
        error as Error
      );
    }
  }

  /**
   * Build context string from search results
   */
  private buildContext(searchResults: SearchResult[]): string {
    return searchResults
      .map((result, index) => {
        const sourceNum = index + 1;
        const citation = formatCitation(result.chunk.metadata);
        return `[Source ${sourceNum} - ${citation}]\n${result.chunk.text}`;
      })
      .join('\n\n---\n\n');
  }

  /**
   * Build prompt for Claude
   */
  private buildPrompt(question: string, context: string): string {
    return `You are a helpful assistant answering questions based solely on the provided context.

Context from retrieved sources:

${context}

---

Question: ${question}

Instructions:
- Answer using ONLY the provided context above
- Cite sources using [Source N] notation where N is the source number
- If the context is insufficient to answer the question, state "I don't have enough information to answer this question based on the provided sources."
- For video sources, include timestamps when referencing specific information
- Be concise but comprehensive
- Do not make up information or use knowledge outside the provided context
- If multiple sources support a claim, cite all relevant sources

Answer:`;
  }

  /**
   * Extract citations from the generated answer
   */
  private extractCitations(answer: string, searchResults: SearchResult[]): Citation[] {
    const citations: Citation[] = [];
    const citationRegex = /\[Source (\d+)\]/g;
    let match;

    while ((match = citationRegex.exec(answer)) !== null) {
      const sourceNum = parseInt(match[1], 10);
      if (sourceNum > 0 && sourceNum <= searchResults.length) {
        const result = searchResults[sourceNum - 1];
        const citation: Citation = {
          text: match[0],
          source: result.chunk.metadata,
          formattedCitation: formatCitation(result.chunk.metadata),
        };
        
        // Avoid duplicate citations
        if (!citations.some(c => c.formattedCitation === citation.formattedCitation)) {
          citations.push(citation);
        }
      }
    }

    return citations;
  }

  /**
   * Generate a streaming response to a question using retrieved context
   * @param onChunk - Callback function called for each chunk of text
   */
  async generateStream(
    question: string,
    searchResults: SearchResult[],
    onChunk: (chunk: string) => void,
    options: GenerationOptions = {}
  ): Promise<RAGResponse> {
    const startTime = Date.now();

    try {
      logger.info(`Generating streaming response for question: "${question}"`);

      // Build context from search results
      const context = this.buildContext(searchResults);

      // Build prompt
      const prompt = this.buildPrompt(question, context);

      // Generate streaming response
      const stream = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: options.maxTokens || 4096,
        temperature: options.temperature || 0.1,
        stream: true,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      let answer = '';

      // Process stream
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          const chunk = event.delta.text;
          answer += chunk;
          onChunk(chunk);
        }
      }

      // Extract citations from answer
      const citations = this.extractCitations(answer, searchResults);

      const generationTime = Date.now() - startTime;
      logger.info(`Generated streaming response in ${generationTime}ms`);

      return {
        answer,
        sources: searchResults,
        citations,
        metadata: {
          retrievalTime: 0, // Set by caller
          generationTime,
          totalTime: generationTime,
        },
      };
    } catch (error) {
      logger.error('Error generating streaming response:', error);
      throw new GenerationError(
        'Failed to generate streaming response',
        {
          question,
          searchResultsCount: searchResults.length,
          model: this.model,
        },
        error as Error
      );
    }
  }

  /**
   * Generate a summary of multiple documents
   */
  async summarize(searchResults: SearchResult[], options: GenerationOptions = {}): Promise<string> {
    try {
      logger.info(`Generating summary of ${searchResults.length} documents`);

      const context = this.buildContext(searchResults);

      const prompt = `Please provide a comprehensive summary of the following documents:

${context}

Summary:`;

      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: options.maxTokens || 2048,
        temperature: options.temperature || 0.3,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      return response.content[0].type === 'text' ? response.content[0].text : '';
    } catch (error) {
      logger.error('Error generating summary:', error);
      throw new GenerationError(
        'Failed to generate summary',
        {
          searchResultsCount: searchResults.length,
          model: this.model,
        },
        error as Error
      );
    }
  }
}

