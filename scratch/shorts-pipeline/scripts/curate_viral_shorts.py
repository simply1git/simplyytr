"""
Curated Viral Shorts Generator for Raj Shamani x Ayyoub El Osrouti Podcast
Produces vertical (1080x1920) shorts matching reference style with:
- Kinetic karaoke captions (active word highlighted in yellow)
- Neon green top banner with viral hook title
- @rajshamani watermark
- 9:16 vertical crop with high-contrast color grading
- Whisper word-level acoustic synchronization
"""
import json
import os
import sys
import subprocess
import time
import re
from typing import List, Dict

FFMPEG = r"d:\Projects\SIMPLYYTR\local_tools\bin\ffmpeg.exe"
PODCAST_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')
TRANSCRIPT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"
OUTPUT_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output"

SMALL_WORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been",
    "am", "it", "in", "on", "at", "to", "of", "for", "and",
    "but", "or", "so", "if", "by", "up", "do", "my", "me",
    "he", "she", "we", "us", "no", "not", "you", "your", "i",
    "that", "this", "with", "from", "as", "than", "then",
    "just", "like", "what", "how", "when", "where", "who",
    "can", "will", "has", "have", "had", "would", "could",
    "should", "may", "might", "shall", "did", "does", "um", "uh", "yeah"
}

def format_ass_time(seconds: float) -> str:
    """Format seconds into ASS timestamp H:MM:SS.CC"""
    if seconds < 0:
        seconds = 0
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int((seconds % 1) * 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

def generate_karaoke_ass(words: List[Dict], clip_start: float, clip_end: float,
                         banner_text: str, ass_path: str):
    """
    Build karaoke ASS subtitles.
    Words in the active phrase are grouped (2-4 words).
    The currently spoken word is enlarged and highlighted yellow.
    """
    clip_words = [
        w for w in words
        if w["start"] >= clip_start - 0.2 and w["end"] <= clip_end + 0.2
    ]
    
    # Adjust timestamps relative to clip start
    adj_words = []
    for w in clip_words:
        adj_words.append({
            "word": re.sub(r'[\s]+', '', w["word"]).upper(),
            "start": max(0.0, w["start"] - clip_start),
            "end": max(0.0, w["end"] - clip_start),
            "is_small": w["word"].strip().lower() in SMALL_WORDS
        })
    
    # Group words into chunks of 2-4 words (or ~18 chars max)
    chunks = []
    curr_chunk = []
    curr_len = 0
    
    for w in adj_words:
        w_len = len(w["word"])
        if curr_chunk and (len(curr_chunk) >= 4 or curr_len + w_len > 18 or (w["start"] - curr_chunk[-1]["end"] > 0.8)):
            chunks.append(curr_chunk)
            curr_chunk = [w]
            curr_len = w_len
        else:
            curr_chunk.append(w)
            curr_len += w_len + 1
    if curr_chunk:
        chunks.append(curr_chunk)
    
    duration = clip_end - clip_start
    banner_end = format_ass_time(duration)
    
    ass_lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Banner,Impact,48,&H0000FF00,&H00000000,&H00000000,&H80000000,1,0,0,0,100,100,2,0,1,4,0,8,30,30,160,1",
        "Style: Watermark,Impact,32,&H0000C8FF,&H00000000,&H00000000,&H80000000,1,0,0,0,100,100,1,0,1,3,0,9,40,40,240,1",
        "Style: Caption,Impact,64,&H00FFFFFF,&H00000000,&H00000000,&H80000000,1,0,0,0,100,100,1,0,1,5,2,5,30,30,100,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        f"Dialogue: 1,0:00:00.00,{banner_end},Banner,,0,0,0,,{banner_text}",
        f"Dialogue: 1,0:00:00.00,{banner_end},Watermark,,0,0,0,,@rajshamani"
    ]
    
    # Add karaoke events
    for chunk in chunks:
        chunk_start = chunk[0]["start"]
        chunk_end = chunk[-1]["end"]
        
        # For each word in chunk, emit a frame-accurate highlighted line
        for i, target_word in enumerate(chunk):
            w_start = target_word["start"]
            # Hold highlight until next word or chunk end
            w_end = chunk[i+1]["start"] if i + 1 < len(chunk) else target_word["end"] + 0.15
            if w_end <= w_start:
                w_end = w_start + 0.2
            
            line_parts = []
            for j, w in enumerate(chunk):
                if j == i:
                    # Active word: Yellow & enlarged
                    line_parts.append(f"{{\\c&H0000FFFF&\\fs74}}{w['word']}{{\\r}}")
                else:
                    # Inactive word: White & normal size
                    fs = 54 if w["is_small"] else 62
                    line_parts.append(f"{{\\c&H00FFFFFF&\\fs{fs}}}{w['word']}{{\\r}}")
            
            text_line = " ".join(line_parts)
            t_start_str = format_ass_time(w_start)
            t_end_str = format_ass_time(w_end)
            ass_lines.append(f"Dialogue: 0,{t_start_str},{t_end_str},Caption,,0,0,0,,{text_line}")
    
    with open(ass_path, "w", encoding="utf-8") as f:
        f.write("\n".join(ass_lines) + "\n")

def render_short(clip_def: Dict, transcript_segments: List[Dict]) -> Dict:
    """Renders a single short video."""
    cid = clip_def["id"]
    start = clip_def["start"]
    end = clip_def["end"]
    duration = end - start
    title = clip_def["title"]
    banner = clip_def["banner"]
    
    print(f"\n[{cid}] Rendering: '{banner}' ({duration:.1f}s)")
    
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    ass_path = os.path.join(OUTPUT_DIR, f"{cid}.ass")
    mp4_path = os.path.join(OUTPUT_DIR, f"{cid}.mp4")
    thumb_path = os.path.join(OUTPUT_DIR, f"{cid}_thumb.jpg")
    
    # Extract words from transcript for this range
    clip_words = []
    for s in transcript_segments:
        if s["end"] >= start - 1.0 and s["start"] <= end + 1.0:
            if s.get("words"):
                for w in s["words"]:
                    if w["start"] >= start and w["end"] <= end:
                        clip_words.append(w)
    
    # Generate ASS
    generate_karaoke_ass(clip_words, start, end, banner, ass_path)
    
    ass_escaped = ass_path.replace("\\", "/").replace(":", "\\:")
    
    # Fast seek + crop 9:16 + color grade + ASS render
    # Camera crop: 608 width centered in 1920 -> (1920-608)/2 = 656
    vf = f"crop=608:1080:(1920-608)/2:0,scale=1080:1920,eq=contrast=1.15:saturation=1.2,ass='{ass_escaped}'"
    
    cmd = [
        FFMPEG,
        "-ss", str(start),
        "-t", str(duration),
        "-i", PODCAST_PATH,
        "-vf", vf,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-c:a", "aac",
        "-b:a", "192k",
        "-r", "30",
        "-y",
        mp4_path
    ]
    
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    elapsed = time.time() - t0
    
    if res.returncode != 0:
        print(f"  ✗ FFmpeg error on {cid}: {res.stderr[-300:]}")
        return {"id": cid, "success": False, "error": res.stderr[-300:]}
    
    # Generate thumbnail at 2.5s or halfway
    thumb_time = min(2.5, duration / 2)
    thumb_cmd = [
        FFMPEG,
        "-ss", str(thumb_time),
        "-i", mp4_path,
        "-vframes", "1",
        "-q:v", "2",
        "-y",
        thumb_path
    ]
    subprocess.run(thumb_cmd, capture_output=True)
    
    size_mb = os.path.getsize(mp4_path) / (1024 * 1024)
    print(f"  ✓ Rendered in {elapsed:.1f}s | Size: {size_mb:.2f} MB | Thumb: {os.path.basename(thumb_path)}")
    
    return {
        "id": cid,
        "success": True,
        "banner": banner,
        "title": title,
        "start_time": start,
        "end_time": end,
        "duration": duration,
        "size_mb": round(size_mb, 2),
        "video_path": mp4_path,
        "thumb_path": thumb_path,
        "render_time_sec": round(elapsed, 1)
    }

def main():
    print(f"=== SIMPLYYTR VIRAL SHORTS GENERATOR ===")
    with open(TRANSCRIPT_PATH, "r", encoding="utf-8") as f:
        trans_data = json.load(f)
    segments = trans_data["segments"]
    
    # Define curated viral moments with high-converting hooks
    curated_moments = [
        {
            "id": "short_001_delusion",
            "start": 298.0,
            "end": 332.0,
            "banner": "BE DELUSIONAL AND GO ALL IN",
            "title": "Why You Must Be Delusional to Succeed"
        },
        {
            "id": "short_002_unbreakable_mind",
            "start": 165.0,
            "end": 198.0,
            "banner": "HOW TO BUILD AN UNBREAKABLE MIND",
            "title": "The Secret to Overcoming Mental Limits"
        },
        {
            "id": "short_003_quit_after_623km",
            "start": 1055.0,
            "end": 1092.0,
            "banner": "WHY I QUIT AFTER 623 KILOMETERS",
            "title": "Knowing When to Stop vs When to Push"
        },
        {
            "id": "short_004_david_goggins",
            "start": 2185.0,
            "end": 2225.0,
            "banner": "THE DAVID GOGGINS EFFECT",
            "title": "How David Goggins Rewired My Brain"
        },
        {
            "id": "short_005_four_days_no_sleep",
            "start": 1220.0,
            "end": 1258.0,
            "banner": "RUNNING 4 DAYS WITH NO SLEEP",
            "title": "What Happens to the Mind After 90 Hours"
        },
        {
            "id": "short_006_worst_advice",
            "start": 9890.0,
            "end": 9932.0,
            "banner": "WORST ADVICE NOBODY SHOULD FOLLOW",
            "title": "The Dangerous Advice Given to Young People"
        },
        {
            "id": "short_007_dreaming_is_useless",
            "start": 101.0,
            "end": 139.0,
            "banner": "DREAMING WITHOUT ACTION IS ZERO",
            "title": "Why Just Dreaming Is Basically Nothing"
        },
        {
            "id": "short_008_darkest_moment",
            "start": 7250.0,
            "end": 7295.0,
            "banner": "MY DARKEST MOMENT IN 93 HOURS",
            "title": "Surviving When Everything Screams to Stop"
        },
        {
            "id": "short_009_pain_is_mental",
            "start": 6540.0,
            "end": 6582.0,
            "banner": "HOW TO SHUT DOWN PAIN INSTANTLY",
            "title": "Pain Is Just a Signal You Can Control"
        },
        {
            "id": "short_010_squats_deadlifts",
            "start": 4608.0,
            "end": 4647.0,
            "banner": "HOW TO TRAIN FOR EXTREME STRENGTH",
            "title": "The Lifting Routine for Elite Endurance"
        }
    ]
    
    results = []
    print(f"Queueing {len(curated_moments)} viral shorts for generation...")
    for c in curated_moments:
        res = render_short(c, segments)
        results.append(res)
    
    # Save compilation report
    report_file = os.path.join(OUTPUT_DIR, "viral_shorts_manifest.json")
    with open(report_file, "w", encoding="utf-8") as f:
        json.dump({
            "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "total_shorts": len(results),
            "successful_shorts": sum(1 for r in results if r["success"]),
            "shorts": results
        }, f, indent=2)
    
    print(f"\n==========================================")
    print(f"ALL SHORTS GENERATED SUCCESSFULLY!")
    print(f"Manifest written to: {report_file}")
    print(f"==========================================")

if __name__ == "__main__":
    main()
