/**
 * Video Processor - Transcribes videos and creates temporal chunks
 * Uses Whisper for transcription and Claude for frame descriptions
 * 
 * Note: This implementation assumes you have:
 * 1. faster-whisper installed (Python): pip install faster-whisper
 * 2. FFmpeg installed: brew install ffmpeg (macOS) or apt-get install ffmpeg (Linux)
 * 3. A Python script wrapper for faster-whisper (see scripts/transcribe_video.py)
 */

import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import Anthropic from '@anthropic-ai/sdk';
import type { Chunk, VideoMetadata, IngestionResult } from '../types/index.js';
import { config } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { generateChunkId } from '../utils/helpers.js';

const execAsync = promisify(exec);

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

interface FrameDescription {
  timestamp: number;
  description: string;
}

export class VideoProcessor {
  private chunkDuration: number;
  private anthropic: Anthropic;

  constructor() {
    this.chunkDuration = config.chunking.video.chunkDuration;
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
  }

  /**
   * Process a video file and extract chunks
   */
  async process(filePath: string): Promise<IngestionResult> {
    try {
      logger.info(`Processing video: ${filePath}`);

      // Get video duration
      const duration = await this.getVideoDuration(filePath);
      logger.info(`Video duration: ${duration} seconds`);

      // Transcribe video using Whisper
      const transcript = await this.transcribeVideo(filePath);
      logger.info(`Transcription complete: ${transcript.length} segments`);

      // Extract frames for visual description
      const frames = await this.extractFrames(filePath, duration);
      logger.info(`Extracted ${frames.length} frames`);

      // Describe frames using Claude
      const frameDescriptions = await this.describeFrames(frames);
      logger.info(`Generated ${frameDescriptions.length} frame descriptions`);

      // Create temporal chunks
      const chunks = await this.createChunks(
        transcript,
        frameDescriptions,
        filePath,
        path.basename(filePath, path.extname(filePath)),
        duration
      );

      logger.info(`Created ${chunks.length} chunks from video`);

      // Clean up temporary frame files
      await this.cleanupFrames(frames);

      return {
        success: true,
        sourceId: filePath,
        sourceType: 'video',
        chunksCreated: chunks.length,
      };
    } catch (error) {
      logger.error(`Error processing video ${filePath}:`, error);
      return {
        success: false,
        sourceId: filePath,
        sourceType: 'video',
        chunksCreated: 0,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Get video duration using FFmpeg
   */
  private async getVideoDuration(filePath: string): Promise<number> {
    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`
    );
    return parseFloat(stdout.trim());
  }

  /**
   * Transcribe video using Whisper (via Python script)
   * This assumes you have a Python script that uses faster-whisper
   */
  private async transcribeVideo(filePath: string): Promise<TranscriptSegment[]> {
    // Note: You'll need to create scripts/transcribe_video.py
    // This is a placeholder that assumes the script outputs JSON
    const { stdout } = await execAsync(
      `python3 scripts/transcribe_video.py "${filePath}"`
    );
    
    const result = JSON.parse(stdout);
    return result.segments.map((seg: any) => ({
      start: seg.start,
      end: seg.end,
      text: seg.text.trim(),
    }));
  }

  /**
   * Extract frames from video at regular intervals
   */
  private async extractFrames(filePath: string, duration: number): Promise<string[]> {
    const frameInterval = 5; // Extract frame every 5 seconds
    const numFrames = Math.floor(duration / frameInterval);
    const frames: string[] = [];
    const tempDir = path.join(process.cwd(), 'data', 'temp_frames');

    // Create temp directory
    await fs.mkdir(tempDir, { recursive: true });

    for (let i = 0; i < numFrames; i++) {
      const timestamp = i * frameInterval;
      const framePath = path.join(tempDir, `frame_${i}_${timestamp}s.jpg`);
      
      await execAsync(
        `ffmpeg -ss ${timestamp} -i "${filePath}" -vframes 1 -q:v 2 "${framePath}"`
      );
      
      frames.push(framePath);
    }

    return frames;
  }

  /**
   * Describe frames using Claude 3.5 Sonnet
   */
  private async describeFrames(framePaths: string[]): Promise<FrameDescription[]> {
    const descriptions: FrameDescription[] = [];

    for (const framePath of framePaths) {
      // Extract timestamp from filename
      const match = framePath.match(/_(\d+)s\.jpg$/);
      const timestamp = match ? parseInt(match[1]) : 0;

      // Read frame as base64
      const imageData = await fs.readFile(framePath);
      const base64Image = imageData.toString('base64');

      // Describe frame using Claude
      const description = await this.describeFrame(base64Image);
      
      descriptions.push({
        timestamp,
        description,
      });
    }

    return descriptions;
  }

  /**
   * Describe a single frame using Claude
   */
  private async describeFrame(base64Image: string): Promise<string> {
    const message = await this.anthropic.messages.create({
      model: config.anthropic.model,
      max_tokens: 300,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: base64Image,
              },
            },
            {
              type: 'text',
              text: 'Describe what you see in this video frame in 2-3 sentences. Focus on key visual elements, actions, and context.',
            },
          ],
        },
      ],
    });

    return message.content[0].type === 'text' ? message.content[0].text : '';
  }

  /**
   * Create temporal chunks from transcript and frame descriptions
   */
  private async createChunks(
    transcript: TranscriptSegment[],
    frameDescriptions: FrameDescription[],
    filePath: string,
    title: string,
    duration: number
  ): Promise<Chunk[]> {
    const chunks: Chunk[] = [];
    let chunkIndex = 0;

    // Group transcript segments into chunks based on duration
    let currentChunkStart = 0;
    let currentChunkEnd = this.chunkDuration;
    let currentSegments: TranscriptSegment[] = [];

    for (const segment of transcript) {
      if (segment.start >= currentChunkEnd) {
        // Create chunk from accumulated segments
        if (currentSegments.length > 0) {
          chunks.push(
            this.createChunk(
              currentSegments,
              frameDescriptions,
              filePath,
              title,
              duration,
              currentChunkStart,
              currentChunkEnd,
              chunkIndex
            )
          );
          chunkIndex++;
        }

        // Start new chunk
        currentChunkStart = currentChunkEnd;
        currentChunkEnd = currentChunkStart + this.chunkDuration;
        currentSegments = [segment];
      } else {
        currentSegments.push(segment);
      }
    }

    // Add final chunk
    if (currentSegments.length > 0) {
      chunks.push(
        this.createChunk(
          currentSegments,
          frameDescriptions,
          filePath,
          title,
          duration,
          currentChunkStart,
          Math.min(currentChunkEnd, duration),
          chunkIndex
        )
      );
    }

    return chunks;
  }

  /**
   * Create a single chunk with transcript and frame description
   */
  private createChunk(
    segments: TranscriptSegment[],
    frameDescriptions: FrameDescription[],
    filePath: string,
    title: string,
    duration: number,
    timestampStart: number,
    timestampEnd: number,
    chunkIndex: number
  ): Chunk {
    // Combine transcript segments
    const transcriptText = segments.map(s => s.text).join(' ');

    // Find relevant frame descriptions for this time range
    const relevantFrames = frameDescriptions.filter(
      f => f.timestamp >= timestampStart && f.timestamp < timestampEnd
    );

    // Combine transcript with frame descriptions
    let chunkText = `Transcript: ${transcriptText}`;
    if (relevantFrames.length > 0) {
      const frameText = relevantFrames
        .map(f => `[${Math.floor(f.timestamp)}s] ${f.description}`)
        .join(' ');
      chunkText += `\n\nVisual Context: ${frameText}`;
    }

    const metadata: VideoMetadata = {
      sourceType: 'video',
      sourceId: filePath,
      title,
      timestampStart,
      timestampEnd,
      duration,
      filePath,
      chunkIndex,
      totalChunks: 0, // Will be updated after all chunks are created
      createdAt: new Date(),
      frameDescription: relevantFrames.map(f => f.description).join(' '),
    };

    return {
      id: generateChunkId(filePath, chunkIndex),
      text: chunkText,
      metadata,
    };
  }

  /**
   * Clean up temporary frame files
   */
  private async cleanupFrames(framePaths: string[]): Promise<void> {
    for (const framePath of framePaths) {
      try {
        await fs.unlink(framePath);
      } catch (error) {
        logger.warn(`Failed to delete frame ${framePath}:`, error);
      }
    }

    // Remove temp directory if empty
    try {
      const tempDir = path.join(process.cwd(), 'data', 'temp_frames');
      await fs.rmdir(tempDir);
    } catch {
      // Directory not empty or doesn't exist, ignore
    }
  }
}

