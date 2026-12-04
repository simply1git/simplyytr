#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — MoneyPrinter B-Roll Splicer & Cutaway Engine
Dynamically analyzes dialogue transcripts, identifies monotone speaker stretches (>4.5s),
extracts semantic visual keywords, and splices cinematic B-roll cutaways with smooth crossfades
without interrupting speech or vocal cadence.
"""

import os
import re
import sys
import json
import time
import subprocess
from typing import List, Dict, Optional, Tuple

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BROLL_DIR = os.path.join(REPO_ROOT, "local_tools", "broll")
CACHE_DIR = os.path.join(BROLL_DIR, "cache")
LOCAL_FFMPEG = os.path.join(REPO_ROOT, "local_tools", "bin", "ffmpeg.exe")
FFMPEG = LOCAL_FFMPEG if os.path.exists(LOCAL_FFMPEG) else "ffmpeg"

STOP_WORDS = {
    "a", "an", "the", "and", "or", "but", "if", "because", "as", "what",
    "which", "this", "that", "these", "those", "then", "just", "so", "than",
    "such", "both", "through", "about", "for", "is", "of", "while", "during",
    "to", "from", "in", "out", "on", "off", "again", "further", "then", "once",
    "here", "there", "when", "where", "why", "how", "all", "any", "both", "each",
    "few", "more", "most", "other", "some", "such", "no", "nor", "not", "only",
    "own", "same", "so", "than", "too", "very", "can", "will", "just", "don",
    "should", "now", "i", "you", "he", "she", "it", "we", "they", "me", "him",
    "her", "us", "them", "my", "your", "his", "their", "did", "doing", "said"
}

def extract_visual_keywords(text: str, max_keywords: int = 3) -> List[str]:
    """Extracts high-yield visual nouns/action verbs from speech text."""
    words = re.findall(r'[a-zA-Z]{3,}', text.lower())
    filtered = [w for w in words if w not in STOP_WORDS]
    
    # Priority keywords for athletics, psychology, business, AI & podcast storytelling
    priority_map = {
        "ai": "futuristic neural network glowing data",
        "openai": "futuristic computing server lab",
        "chatgpt": "digital interface typing hologram",
        "superintelligence": "cosmic neural intelligence light",
        "technology": "high tech robotics chip macro",
        "future": "futuristic skyline sunrise horizon",
        "india": "mumbai skyline lights architectural",
        "startup": "modern startup glass office night",
        "founder": "focused entrepreneur studio lighting",
        "ambition": "mountain summit silhouette sunrise",
        "fear": "dark moody lightning clouds storm",
        "communication": "microphone studio dark dramatic",
        "run": "running marathon",
        "running": "athlete running road",
        "marathon": "ultra marathon endurance",
        "limits": "mountain climber silhouette",
        "mind": "brain neural connections",
        "brain": "synapse neural network glow",
        "delusional": "focused warrior face",
        "pain": "heavy rain dark gym workout",
        "goggins": "intense workout pullups",
        "sleep": "night sky time lapse",
        "deadlift": "powerlifting weights gym",
        "money": "luxury city skyline night",
        "business": "modern high tech skyscraper",
        "discipline": "morning sunrise fog running"
    }

    found = []
    for w in filtered:
        if w in priority_map:
            found.append(priority_map[w])
        elif len(w) >= 4 and w not in found:
            found.append(f"cinematic {w}")
            
    if not found:
        found = ["cinematic dark atmosphere", "intense dramatic focus"]

    return found[:max_keywords]

def find_monotone_stretches(cues: List[Dict], min_duration: float = 4.5) -> List[Dict]:
    """
    Finds dialogue stretches without natural pauses or speaker switches longer than min_duration.
    Supports cues with either 'word' or 'text' tokens.
    """
    stretches = []
    if not cues:
        return stretches

    def _tok(c: Dict) -> str:
        return str(c.get("text") or c.get("word") or "").strip()

    current_stretch_words = []
    stretch_start = float(cues[0].get("start", 0.0))
    last_end = stretch_start

    for cue in cues:
        w_start = float(cue.get("start", last_end))
        w_end = float(cue.get("end", w_start + 0.3))
        if not _tok(cue):
            continue

        # If gap between words > 0.8s, evaluate previous stretch
        if w_start - last_end > 0.8:
            dur = last_end - stretch_start
            if dur >= min_duration:
                text_block = " ".join([_tok(w) for w in current_stretch_words])
                stretches.append({
                    "start": round(stretch_start + 0.5, 2),
                    "end": round(last_end - 0.3, 2),
                    "duration": round(dur - 0.8, 2),
                    "text": text_block,
                    "keywords": extract_visual_keywords(text_block)
                })
            stretch_start = w_start
            current_stretch_words = []

        current_stretch_words.append(cue)
        last_end = w_end

    dur = last_end - stretch_start
    if dur >= min_duration:
        text_block = " ".join([_tok(w) for w in current_stretch_words])
        stretches.append({
            "start": round(stretch_start + 0.5, 2),
            "end": round(last_end - 0.3, 2),
            "duration": round(dur - 0.8, 2),
            "text": text_block,
            "keywords": extract_visual_keywords(text_block)
        })

    return stretches

def generate_procedural_broll(output_path: str, duration: float, label: str = "B-ROLL", width: int = 1080, height: int = 680):
    """
    Generates a crisp dark ambient motion cutaway sized cleanly to avoid covering
    top hook headlines (y<560) and lower yellow subtitles (y>1240).
    """
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    clean_label = re.sub(r'[^\w\s]', '', label).strip().upper()
    dur_str = f"{duration:.2f}"

    filter_graph = (
        f"color=c=0x0a0b10:s={width}x{height}:d={dur_str}[bg];"
        f"color=c=0x00F0FF:s={width}x{height}:d={dur_str},geq='128+60*sin(X/180+T*1.5)*cos(Y/180+T)':128:128[wave];"
        f"[bg][wave]blend=all_mode='overlay':all_opacity=0.22,"
        f"drawbox=y=0:h={height}:color=black@0.35:t=fill,"
        f"drawtext=text='{clean_label}':fontcolor=white@0.82:fontsize=42:x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=black@0.65:boxborderw=16"
    )

    cmd = [
        FFMPEG, "-y",
        "-f", "lavfi", "-i", filter_graph,
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22",
        "-t", dur_str,
        output_path
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

def splice_broll_cutaways(
    input_video: str,
    output_video: str,
    cutaways: List[Dict],
    framing_mode: str = "LETTERBOX_HOOK_TOP"
) -> bool:
    """
    Splices B-roll cutaway overlays into input_video at specified timestamps
    while keeping top hook banners and lower subtitles unobscured.
    """
    if not os.path.exists(input_video):
        return False
    if not cutaways:
        import shutil
        shutil.copy(input_video, output_video)
        return True

    os.makedirs(CACHE_DIR, exist_ok=True)
    mode_u = (framing_mode or "LETTERBOX_HOOK_TOP").upper()
    # Keep overlay strictly above subtitles so captions and bottom bands remain crisp
    overlay_h = 680 if "LETTERBOX" in mode_u else 720
    overlay_y = 560 if "LETTERBOX" in mode_u else 280

    broll_inputs = []
    overlay_filters = []
    current_stream = "[0:v]"

    for idx, cut in enumerate(cutaways[:3]):
        c_start = cut["start"]
        c_end = min(c_start + 3.2, cut["end"])
        c_dur = max(1.2, c_end - c_start)
        kw = cut.get("keywords", ["FOCUS"])[0]

        broll_clip = cut.get("video_path")
        if not broll_clip or not os.path.exists(broll_clip):
            broll_clip = os.path.join(CACHE_DIR, f"procedural_{idx}_{int(time.time())}.mp4")
            generate_procedural_broll(broll_clip, c_dur + 0.4, label=kw, width=1080, height=overlay_h)

        broll_inputs.extend(["-ss", "0", "-t", str(c_dur), "-i", broll_clip])
        input_idx = idx + 1

        next_stream = f"[v_broll_{idx}]" if idx < len(cutaways[:3]) - 1 else "[v_out]"
        overlay_filter = (
            f"[{input_idx}:v]scale=1080:{overlay_h}:force_original_aspect_ratio=increase,crop=1080:{overlay_h},"
            f"format=yuva420p,fade=in:st=0:d=0.25:alpha=1,fade=out:st={max(0.1, c_dur - 0.25):.2f}:d=0.25:alpha=1[broll_fg_{idx}];"
            f"{current_stream}[broll_fg_{idx}]overlay=x=0:y={overlay_y}:enable='between(t,{c_start},{c_end})'{next_stream}"
        )
        overlay_filters.append(overlay_filter)
        current_stream = next_stream

    full_filter = ";".join(overlay_filters)

    cmd = [
        FFMPEG, "-y",
        "-i", input_video
    ] + broll_inputs + [
        "-filter_complex", full_filter,
        "-map", current_stream,
        "-map", "0:a?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "copy",
        output_video
    ]

    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        print(f"B-roll splicing failed: {res.stderr[-300:]}")
        return False
    return True

def main():
    import argparse
    parser = argparse.ArgumentParser(description="SIMPLYYTR 2.1 — B-Roll Splicer & Cutaway Engine")
    parser.add_argument("--input-video", type=str, required=False, help="Input video MP4 path")
    parser.add_argument("--output-video", type=str, required=False, help="Output spliced MP4 path")
    parser.add_argument("--transcript-path", type=str, required=False, help="JSON transcript with cues")
    parser.add_argument("--framing-mode", type=str, default="LETTERBOX_HOOK_TOP", help="Layout framing mode")
    parser.add_argument("--min-duration", type=float, default=3.2, help="Minimum monologue duration to trigger cutaway")
    args = parser.parse_args()

    if not args.input_video or not args.output_video:
        sample_cues = [
            {"word": "When", "start": 1.0, "end": 1.3},
            {"word": "you", "start": 1.3, "end": 1.5},
            {"word": "run", "start": 1.5, "end": 1.8},
            {"word": "an", "start": 1.8, "end": 2.0},
            {"word": "ultra", "start": 2.0, "end": 2.4},
            {"word": "marathon", "start": 2.4, "end": 3.0},
            {"word": "your", "start": 3.0, "end": 3.3},
            {"word": "mind", "start": 3.3, "end": 3.6},
            {"word": "tells", "start": 3.6, "end": 3.9},
            {"word": "you", "start": 3.9, "end": 4.1},
            {"word": "to", "start": 4.1, "end": 4.3},
            {"word": "stop", "start": 4.3, "end": 4.7},
            {"word": "because", "start": 4.7, "end": 5.0},
            {"word": "the", "start": 5.0, "end": 5.2},
            {"word": "pain", "start": 5.2, "end": 5.6},
            {"word": "is", "start": 5.6, "end": 5.8},
            {"word": "unbearable", "start": 5.8, "end": 6.8}
        ]
        stretches = find_monotone_stretches(sample_cues, min_duration=args.min_duration)
        print(f"Identified {len(stretches)} monotone speech window(s):")
        for s in stretches:
            print(f" - [{s['start']}s -> {s['end']}s] ({s['duration']}s): Keywords: {s['keywords']}")
        return

    cues = []
    if args.transcript_path and os.path.exists(args.transcript_path):
        with open(args.transcript_path, "r", encoding="utf-8") as f:
            tdata = json.load(f)
            cues = tdata.get("cues", tdata.get("segments", []))
            if cues and "words" in cues[0]:
                flattened = []
                for seg in cues:
                    flattened.extend(seg.get("words", []))
                cues = flattened

    stretches = find_monotone_stretches(cues, min_duration=args.min_duration)
    if not stretches and len(cues) >= 6:
        # Fallback to single highlight B-roll card at 35% of clip
        total_span = max(8.0, float(cues[-1].get("end", 15.0)))
        mid_t = round(min(total_span * 0.35, max(2.0, total_span - 4.0)), 2)
        sample_txt = " ".join(str(c.get("text") or c.get("word") or "") for c in cues[:18])
        stretches = [{
            "start": mid_t,
            "end": round(mid_t + 3.0, 2),
            "duration": 3.0,
            "text": sample_txt,
            "keywords": extract_visual_keywords(sample_txt),
        }]

    print(f"Splicing {len(stretches)} B-roll cutaway(s) ({args.framing_mode}) into {args.input_video}...")
    success = splice_broll_cutaways(args.input_video, args.output_video, stretches, framing_mode=args.framing_mode)
    if success:
        print(f"✓ B-roll cutaways spliced successfully: {args.output_video}")
    else:
        print(f"✗ Failed to splice B-roll cutaways.")
        sys.exit(1)

if __name__ == "__main__":
    main()
