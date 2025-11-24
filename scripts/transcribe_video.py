#!/usr/bin/env python3
"""
Video transcription script using faster-whisper
Requires: pip install faster-whisper

Usage: python3 transcribe_video.py <video_file_path>
Output: JSON with segments containing start, end, and text
"""

import sys
import json
from faster_whisper import WhisperModel

def transcribe_video(video_path: str) -> dict:
    """
    Transcribe video using faster-whisper
    
    Args:
        video_path: Path to video file
        
    Returns:
        Dictionary with segments list
    """
    # Initialize model (large-v3 for best accuracy)
    # Use GPU if available, otherwise CPU
    model = WhisperModel("large-v3", device="auto", compute_type="float16")
    
    # Transcribe with word-level timestamps
    segments, info = model.transcribe(
        video_path,
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,  # Voice activity detection
        vad_parameters=dict(min_silence_duration_ms=500)
    )
    
    # Convert segments to list
    result_segments = []
    for segment in segments:
        result_segments.append({
            "start": segment.start,
            "end": segment.end,
            "text": segment.text,
            "words": [
                {
                    "word": word.word,
                    "start": word.start,
                    "end": word.end,
                    "probability": word.probability
                }
                for word in (segment.words or [])
            ]
        })
    
    return {
        "language": info.language,
        "language_probability": info.language_probability,
        "duration": info.duration,
        "segments": result_segments
    }

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python3 transcribe_video.py <video_file_path>", file=sys.stderr)
        sys.exit(1)
    
    video_path = sys.argv[1]
    
    try:
        result = transcribe_video(video_path)
        print(json.dumps(result, indent=2))
    except Exception as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        sys.exit(1)

