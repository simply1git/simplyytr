#!/usr/bin/env python3
"""
SIMPLYYTR 4.0 — Narration TTS + Word-Level Forced Alignment Pipeline
Generates:
  1. Narration audio (.mp3/.wav) via edge-tts (or clean FFmpeg fallback when offline)
  2. Frame-accurate 30fps word timestamps (`[{ text, startFrame, endFrame }]`) via faster-whisper
     (or deterministic syllable-paced alignment when Whisper weights aren't cached)
  3. Writes `remotion_props.json` directly consumable by Remotion Studio compositions.
"""

import argparse
import asyncio
import json
import subprocess
import sys
from pathlib import Path


async def synthesize_edge_tts(text: str, voice: str, out_mp3: Path) -> bool:
    try:
        import edge_tts  # type: ignore

        communicate = edge_tts.Communicate(text, voice)
        await communicate.save(str(out_mp3))
        return out_mp3.exists() and out_mp3.stat().st_size > 0
    except Exception:
        return False


def align_with_faster_whisper(audio_path: Path, fps: int = 30) -> list[dict] | None:
    try:
        from faster_whisper import WhisperModel  # type: ignore

        model = WhisperModel("base", device="cpu", compute_type="int8")
        segments, _ = model.transcribe(str(audio_path), word_timestamps=True)
        cues = []
        for seg in segments:
            for w in getattr(seg, "words", []) or []:
                cues.append(
                    {
                        "text": w.word.strip(),
                        "startFrame": max(0, int(round(w.start * fps))),
                        "endFrame": max(1, int(round(w.end * fps))),
                    }
                )
        return cues if cues else None
    except Exception:
        return None


def deterministic_word_alignment(text: str, fps: int = 30, wpm: int = 160) -> list[dict]:
    """Deterministic frame-accurate pacing fallback when offline."""
    words = [w for w in text.strip().split() if w]
    sec_per_word = 60.0 / max(80, wpm)
    cues = []
    cursor = 0.0
    for w in words:
        dur = max(0.18, sec_per_word * (0.75 + 0.05 * len(w)))
        start_frame = int(round(cursor * fps))
        end_frame = max(start_frame + 1, int(round((cursor + dur) * fps)))
        cues.append({"text": w, "startFrame": start_frame, "endFrame": end_frame})
        cursor += dur
    return cues


def main() -> int:
    parser = argparse.ArgumentParser(description="SIMPLYYTR 4.0 TTS & Word Aligner")
    parser.add_argument("--script", required=True)
    parser.add_argument("--voice", default="en-US-GuyNeural")
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--job-id", required=True)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    audio_path = out_dir / f"{args.job_id}_narration.mp3"
    props_path = out_dir / f"{args.job_id}_remotion_props.json"

    tts_engine = "FALLBACK_SILENCE"
    if not args.offline and asyncio.run(synthesize_edge_tts(args.script, args.voice, audio_path)):
        tts_engine = "EDGE_TTS"
    else:
        est_sec = max(2, int(len(args.script.split()) / 2.5))
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f", "lavfi",
                "-i", f"anullsrc=r=48000:cl=stereo:d={est_sec}",
                "-c:a", "libmp3lame",
                "-q:a", "4",
                str(audio_path),
            ],
            check=True,
            capture_output=True,
        )

    align_engine = "DETERMINISTIC_PACER"
    words = None if args.offline else align_with_faster_whisper(audio_path, fps=args.fps)
    if words:
        align_engine = "FASTER_WHISPER"
    else:
        words = deterministic_word_alignment(args.script, fps=args.fps)

    duration_frames = max(30, (words[-1]["endFrame"] + 15) if words else 90)
    payload = {
        "jobId": args.job_id,
        "audioPath": str(audio_path),
        "ttsEngine": tts_engine,
        "alignEngine": align_engine,
        "fps": args.fps,
        "durationInFrames": duration_frames,
        "words": words,
    }
    props_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps({"status": "aligned", "propsPath": str(props_path), "wordCount": len(words), "ttsEngine": tts_engine}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
