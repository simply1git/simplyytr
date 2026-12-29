#!/usr/bin/env python3
"""
SIMPLYYTR 3.5 — Compliant FFmpeg Media & Clipping Bounty Rendering Engine
Supports:
  - 16:9 Long-Form Pillar Videos (1920x1080)
  - 9:16 Short-Form Funnel Clips (1080x1920)
  - 9:16 Clipping Bounty Cutter (--mode clip_bounty): cuts exact start/end timestamps from a
    creator-authorized campaign source video, center-crops to 9:16 1080x1920, and normalizes audio.

Strictly avoids Content ID evasion hacks (no color scrambling, no pitch/speed distortion).
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path


def build_ffmpeg_command(
    mode: str,
    title: str,
    output_path: Path,
    duration_sec: int = 8,
    source_video: str | None = None,
    start_sec: float = 0.0,
    end_sec: float = 30.0,
) -> list[str]:
    """Builds a safe, list-based FFmpeg command (never shell=True)."""
    if mode == "clip_bounty":
        if not source_video:
            raise ValueError("--source-video is required for --mode clip_bounty")
        clip_len = max(1.0, float(end_sec) - float(start_sec))
        return [
            "ffmpeg",
            "-y",
            "-ss", f"{start_sec:.2f}",
            "-t", f"{clip_len:.2f}",
            "-i", str(source_video),
            "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "20",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            str(output_path),
        ]

    if mode == "long_form":
        resolution = "1920x1080"
        bg_color = "0x0B0F19"
    elif mode == "short_funnel":
        resolution = "1080x1920"
        bg_color = "0x0E0E11"
    else:
        raise ValueError(f"Unsupported render mode: {mode}")

    safe_title = title.replace(":", " ").replace("'", "").replace('"', "")[:70]
    font_candidates = [
        Path("C:/Windows/Fonts/arialbd.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
        Path("/System/Library/Fonts/Helvetica.ttc"),
    ]
    font_path = next((p for p in font_candidates if p.exists()), None)
    font_opt = (
        f"fontfile='{str(font_path).replace(chr(92), '/').replace(':', chr(92) + ':')}':"
        if font_path
        else ""
    )
    drawtext = (
        f"drawtext={font_opt}expansion=none:text='{safe_title}':fontcolor=white:fontsize=48:"
        f"x=(w-text_w)/2:y=(h-text_h)/2"
    )

    return [
        "ffmpeg",
        "-y",
        "-f", "lavfi",
        "-i", f"color=c={bg_color}:s={resolution}:d={duration_sec}:r=30",
        "-f", "lavfi",
        "-i", f"anullsrc=r=48000:cl=stereo:d={duration_sec}",
        "-vf", drawtext,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "192k",
        "-shortest",
        str(output_path),
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description="SIMPLYYTR 3.5 Media & Clipping Engine")
    parser.add_argument("--mode", choices=["long_form", "short_funnel", "clip_bounty"], required=True)
    parser.add_argument("--job-id", required=True)
    parser.add_argument("--title", default="SIMPLYYTR Clip")
    parser.add_argument("--out-dir", default="/app/data/renders")
    parser.add_argument("--duration", type=int, default=8)
    parser.add_argument("--source-video", default=None)
    parser.add_argument("--start-sec", type=float, default=0.0)
    parser.add_argument("--end-sec", type=float, default=30.0)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    safe_id = "".join(c for c in args.job_id if c.isalnum() or c in ("-", "_"))
    output_path = out_dir / f"{safe_id}_{args.mode}.mp4"

    cmd = build_ffmpeg_command(
        mode=args.mode,
        title=args.title,
        output_path=output_path,
        duration_sec=args.duration,
        source_video=args.source_video,
        start_sec=args.start_sec,
        end_sec=args.end_sec,
    )
    if args.dry_run:
        print(json.dumps({"status": "dry_run", "outputPath": str(output_path), "cmd": cmd}))
        return 0

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        print(proc.stderr, file=sys.stderr)
        return proc.returncode

    print(json.dumps({"status": "rendered", "outputPath": str(output_path), "mode": args.mode}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
