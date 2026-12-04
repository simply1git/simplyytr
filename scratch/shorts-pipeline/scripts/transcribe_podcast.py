"""
Transcribe the full podcast using faster-whisper with word-level timestamps.
Pre-extracts audio to WAV using ffmpeg to avoid PyAV compatibility issues.
"""
import json
import sys
import time
import os
import subprocess
import numpy as np

VENV_SITE = r"d:\Projects\SIMPLYYTR\scratch\test_kokoro_venv\Lib\site-packages"
if VENV_SITE not in sys.path:
    sys.path.insert(0, VENV_SITE)

from faster_whisper import WhisperModel

FFMPEG = r"d:\Projects\SIMPLYYTR\local_tools\bin\ffmpeg.exe"
PODCAST_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')
WAV_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_audio.wav"
OUTPUT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"

def extract_audio():
    """Extract audio to 16kHz mono WAV using ffmpeg."""
    print(f"[{time.strftime('%H:%M:%S')}] Extracting audio to WAV (16kHz mono)...")
    result = subprocess.run([
        FFMPEG, "-i", PODCAST_PATH,
        "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1",
        WAV_PATH, "-y"
    ], capture_output=True, text=True, timeout=600)
    if result.returncode != 0:
        print(f"FFmpeg error: {result.stderr}")
        sys.exit(1)
    size_mb = os.path.getsize(WAV_PATH) / (1024*1024)
    print(f"  Audio extracted: {size_mb:.1f} MB")

def main():
    # Step 1: Extract audio
    if not os.path.exists(WAV_PATH):
        extract_audio()
    else:
        size_mb = os.path.getsize(WAV_PATH) / (1024*1024)
        print(f"[{time.strftime('%H:%M:%S')}] Using existing audio: {size_mb:.1f} MB")
    
    # Step 2: Load model
    print(f"[{time.strftime('%H:%M:%S')}] Loading Whisper model (tiny.en)...")
    model = WhisperModel("tiny.en", device="cpu", compute_type="int8")
    
    # Step 3: Transcribe using numpy array to bypass PyAV
    print(f"[{time.strftime('%H:%M:%S')}] Loading WAV into memory...")
    import wave
    with wave.open(WAV_PATH, 'rb') as wf:
        n_frames = wf.getnframes()
        audio_data = wf.readframes(n_frames)
        sample_rate = wf.getframerate()
    
    audio_np = np.frombuffer(audio_data, dtype=np.int16).astype(np.float32) / 32768.0
    duration = len(audio_np) / sample_rate
    print(f"[{time.strftime('%H:%M:%S')}] Audio loaded: {duration:.1f}s ({duration/60:.1f} min)")
    
    print(f"[{time.strftime('%H:%M:%S')}] Starting transcription...")
    segments_raw, info = model.transcribe(
        audio_np,
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters=dict(
            min_silence_duration_ms=500,
            speech_pad_ms=200,
        ),
        language="en",
    )
    
    print(f"[{time.strftime('%H:%M:%S')}] Language: {info.language} (prob={info.language_probability:.2f})")
    
    segments = []
    word_count = 0
    last_report = 0
    
    for seg in segments_raw:
        words = []
        if seg.words:
            for w in seg.words:
                words.append({
                    "word": w.word.strip(),
                    "start": round(w.start, 3),
                    "end": round(w.end, 3),
                    "probability": round(w.probability, 3)
                })
                word_count += 1
        
        segment_data = {
            "id": seg.id,
            "start": round(seg.start, 3),
            "end": round(seg.end, 3),
            "text": seg.text.strip(),
            "words": words,
            "avg_logprob": round(seg.avg_logprob, 4) if seg.avg_logprob else None,
            "no_speech_prob": round(seg.no_speech_prob, 4) if seg.no_speech_prob else None,
        }
        segments.append(segment_data)
        
        # Progress every 5 min of audio
        if seg.end - last_report > 300:
            pct = (seg.end / duration) * 100 if duration > 0 else 0
            print(f"[{time.strftime('%H:%M:%S')}] Progress: {pct:.1f}% ({seg.end:.0f}s / {duration:.0f}s) — {word_count} words")
            last_report = seg.end
    
    result = {
        "source_file": PODCAST_PATH,
        "language": info.language,
        "language_probability": round(info.language_probability, 3),
        "duration_seconds": round(duration, 3),
        "total_segments": len(segments),
        "total_words": word_count,
        "model": "tiny.en",
        "segments": segments,
    }
    
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    
    print(f"\n[{time.strftime('%H:%M:%S')}] DONE!")
    print(f"  Segments: {len(segments)}")
    print(f"  Words: {word_count}")
    print(f"  Output: {OUTPUT_PATH}")

if __name__ == "__main__":
    main()
