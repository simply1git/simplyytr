r"""
SIMPLYYTR 2.0 — Pinnacle Autonomous Podcast-to-Shorts Fleet Engine
The definitive, god-tier production pipeline combining:
1. Acoustic speech intelligence (word-level Whisper alignment)
2. Viral Retention Score (VRS) algorithmic evaluation (0-100)
3. Shamani Squad visual/typographical/audio formula (neon green banner, ambient canvas, glowing amber typography, ducked phonk)
4. Native CapCut Desktop draft synthesis
5. Complete publishing package (A/B titles, hashtags, description, loop retention telemetry)
"""

import os
import sys
import json
import re
import argparse
import subprocess
import time
from typing import List, Dict

LOCAL_FFMPEG = r"d:\Projects\SIMPLYYTR\local_tools\bin\ffmpeg.exe"
FFMPEG = LOCAL_FFMPEG if os.path.exists(LOCAL_FFMPEG) else "ffmpeg"
DEFAULT_PODCAST = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')
DEFAULT_BGM = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\ref_deep_dive\outro_music.wav"
DEFAULT_OUTRO = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\ref_deep_dive\ref_outro_clip.mp4"
DEFAULT_TRANSCRIPT = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"

# Import sister modules
SKILL_SCRIPTS = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".agent", "skills", "shamani-squad-shorts", "scripts"))
if SKILL_SCRIPTS not in sys.path:
    sys.path.insert(0, SKILL_SCRIPTS)
from shamani_renderer import render_shamani_short, parse_time_sec

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, SCRIPTS_DIR)
from capcut_bridge import create_capcut_draft

EMOJI_PAIRS = [
    "🤯🔥", "🥶🤯", "💀🔥", "🗿🔥", "🥲🥶", "🧠⚡", "💯🔥"
]

def calculate_vrs_score(text: str, duration: float, words: List[Dict]) -> Dict:
    """
    Calculates Viral Retention Score (VRS 0-100) based on:
    - Hook Velocity (0-25): Words per minute and high-impact hook in first 3s
    - Emotional Polarity (0-25): High-valence emotional/intensity words
    - Standalone Quotability (0-25): Self-contained wisdom / contrarian punch
    - Loop Seamlessness (0-25): Sharp punchline ending without trailing fillers
    """
    text_lower = text.lower()
    
    # 1. Hook Velocity (0-25)
    first_words = " ".join([w.get("word", "") for w in words[:10]]).lower()
    hook_tokens = ["never", "always", "stop", "don't", "why", "how", "truth", "secret", "delusional", "quit", "running", "pain"]
    has_hook = any(t in first_words for t in hook_tokens)
    wpm = (len(words) / max(1.0, duration)) * 60.0
    hook_score = 15.0 if has_hook else 8.0
    if 130 <= wpm <= 185:
        hook_score += 10.0
    else:
        hook_score += 5.0
        
    # 2. Emotional Polarity (0-25)
    intensity_words = [
        "pain", "limits", "unbreakable", "suffer", "darkest", "fear", "crazy",
        "impossible", "mindset", "warrior", "zero", "goggins", "hours", "sleep",
        "deadlift", "sacrifice", "destroy", "win", "worst", "advice"
    ]
    intensity_count = sum(1 for w in intensity_words if w in text_lower)
    polarity_score = min(25.0, 10.0 + (intensity_count * 3.5))
    
    # 3. Quotability (0-25)
    quotable_patterns = [
        r"if you.*then", r"you have to", r"most people", r"the only way",
        r"it'?s not about", r"what matters is", r"that'?s why", r"because"
    ]
    has_pattern = any(re.search(p, text_lower) for p in quotable_patterns)
    quotability_score = 22.0 if has_pattern else 16.0
    
    # 4. Loop Seamlessness (0-25)
    # Check if last word is clean punchline vs filler
    fillers = ["um", "uh", "like", "you know", "and", "so", "but"]
    last_words = " ".join([w.get("word", "") for w in words[-3:]]).lower()
    has_filler_end = any(f in last_words for f in fillers)
    loop_score = 14.0 if has_filler_end else 24.0
    
    total_vrs = round(hook_score + polarity_score + quotability_score + loop_score, 1)
    
    return {
        "vrs_total": min(100.0, total_vrs),
        "hook_velocity": round(hook_score, 1),
        "emotional_polarity": round(polarity_score, 1),
        "quotability": round(quotability_score, 1),
        "loop_seamlessness": round(loop_score, 1),
        "wpm": round(wpm, 1)
    }

def generate_publishing_package(banner: str, vrs: Dict, clip_id: str) -> Dict:
    """Generates A/B Titles and SEO package following Shamani Squad taxonomy."""
    # Clean banner for title
    raw_title = banner.split("🔥")[0].split("🧠")[0].split("⚡")[0].split("💀")[0].strip()
    title_title_cased = raw_title.title()
    
    title_a = f"{title_title_cased} 🤯🔥 Ft. @rajshamani #shorts #rajshamani"
    title_b = f"Bro And His Words On {title_title_cased} 🥶🤯 Ft. @rajshamani #shorts"
    title_c = f"Harsh Reality About {title_title_cased} 🥲🥶 Ft. @rajshamani #shorts"
    
    description = (
        f"Ayyoub El Osrouti drops the brutal truth on {raw_title.lower()} with Raj Shamani on Figuring Out.\n\n"
        f"Full Episode: How To Build An Unbreakable Mind & Push Beyond Your Limits | FO578 Raj Shamani\n\n"
        f"#shorts #rajshamani #figuringout #ayyoubelosrouti #motivation #mindset #discipline"
    )
    
    tags = [
        "raj shamani", "figuring out", "ayyoub el osrouti", "motivation",
        "mindset", "shorts", "viral shorts", "unbreakable mind", "success"
    ]
    
    return {
        "titles": {
            "title_a_primary": title_a,
            "title_b_conversational": title_b,
            "title_c_contrarian": title_c
        },
        "description": description,
        "tags": tags,
        "vrs_score": vrs["vrs_total"]
    }

def produce_pinnacle_short(
    clip_def: Dict,
    output_dir: str,
    export_capcut: bool = True
) -> Dict:
    """
    Renders one pinnacle-grade short:
    - Master MP4 with Shamani Squad formula
    - Native CapCut Desktop Draft
    - Publishing metadata & VRS score
    """
    cid = clip_def["id"]
    start_sec = clip_def["start"]
    end_sec = clip_def["end"]
    banner = clip_def["banner"]
    podcast_path = clip_def.get("podcast_path", DEFAULT_PODCAST)
    transcript_path = clip_def.get("transcript_path", DEFAULT_TRANSCRIPT)
    
    os.makedirs(output_dir, exist_ok=True)
    out_mp4 = os.path.join(output_dir, f"{cid}.mp4")
    
    # 1. Load words and compute VRS
    from shamani_renderer import extract_clip_subtitles
    words = extract_clip_subtitles(transcript_path, start_sec, end_sec)
    full_text = " ".join([w["word"] for w in words])
    duration = end_sec - start_sec
    vrs = calculate_vrs_score(full_text, duration, words)
    
    # 2. Render Master 1080x1920 MP4
    print(f"\n========================================================")
    print(f"PINNACLE RENDER: [{cid}] - {banner}")
    print(f"Duration: {duration:.1f}s | Predicted VRS: {vrs['vrs_total']}/100")
    print(f"========================================================")
    
    render_shamani_short(
        video_path=podcast_path,
        start_sec=start_sec,
        end_sec=end_sec,
        banner_text=banner,
        output_path=out_mp4,
        transcript_path=transcript_path
    )
    
    # 3. Export to CapCut Desktop Draft
    capcut_draft_path = None
    if export_capcut:
        try:
            capcut_draft_path = create_capcut_draft(clip_def)
            print(f"✓ Native CapCut Draft created: {capcut_draft_path}")
        except Exception as e:
            print(f"Warning: CapCut export error: {e}")
            
    # 4. Generate Publishing Package
    pub_pkg = generate_publishing_package(banner, vrs, cid)
    
    meta_path = out_mp4.replace(".mp4", "_publish_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump({
            "clip_id": cid,
            "banner": banner,
            "start": start_sec,
            "end": end_sec,
            "duration": duration,
            "vrs_metrics": vrs,
            "publishing_package": pub_pkg,
            "rendered_mp4": out_mp4,
            "capcut_draft": capcut_draft_path
        }, f, indent=2)
        
    return {
        "id": cid,
        "banner": banner,
        "vrs_score": vrs["vrs_total"],
        "video_path": out_mp4,
        "meta_path": meta_path,
        "titles": pub_pkg["titles"]
    }

def run_auto_fleet(
    manifest_path: str,
    output_dir: str,
    limit: int = 3,
    export_capcut: bool = True
) -> List[Dict]:
    """Runs batch pinnacle fleet production on top N clips."""
    with open(manifest_path, "r", encoding="utf-8") as f:
        data = json.load(f)
        
    shorts = data.get("shorts", [])[:limit]
    results = []
    
    print(f"Launching Pinnacle Fleet Production for {len(shorts)} viral shorts...")
    for s in shorts:
        res = produce_pinnacle_short(s, output_dir, export_capcut=export_capcut)
        results.append(res)
        
    # Save fleet summary
    summary_path = os.path.join(output_dir, "pinnacle_fleet_summary.json")
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"\n✓ Pinnacle Fleet complete! Summary saved to {summary_path}")
    return results

def main():
    parser = argparse.ArgumentParser(description="Pinnacle Autonomous Podcast-to-Shorts Engine")
    parser.add_argument("--manifest", type=str, default=r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output_10outof10\manifest_10outof10.json")
    parser.add_argument("--output-dir", type=str, default=r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\pinnacle_fleet")
    parser.add_argument("--limit", type=int, default=3, help="Number of shorts to render")
    parser.add_argument("--no-capcut", action="store_true", help="Disable CapCut draft export")
    
    args = parser.parse_args()
    run_auto_fleet(
        manifest_path=args.manifest,
        output_dir=args.output_dir,
        limit=args.limit,
        export_capcut=not args.no_capcut
    )

if __name__ == "__main__":
    main()
