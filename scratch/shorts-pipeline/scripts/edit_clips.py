"""
Clip Editor — Takes podcast clips and edits them in the reference short style.

Reference Style Elements:
1. 9:16 vertical format (1080x1920)
2. Blurred grayscale background (zoom of main video)
3. Main video centered with slight zoom
4. Green neon top banner with topic title + emoji
5. Kinetic captions: 2-4 words at a time, large bold yellow/golden text
6. Key words LARGER than connector words
7. Brand watermark (optional)
8. High contrast color grading

Uses FFmpeg drawtext filter with ASS subtitle override for kinetic captions.
"""
import json
import os
import sys
import subprocess
import time
import re
import math
from typing import List, Dict, Optional

FFMPEG = r"d:\Projects\SIMPLYYTR\local_tools\bin\ffmpeg.exe"
FFPROBE = "ffprobe"  # from PATH
TRANSCRIPT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"
VIRAL_MOMENTS_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\viral_moments.json"
OUTPUT_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output"
PODCAST_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')

# ═══════════════════════════════════════════════════════════════
# STYLE CONFIGURATION — matching the reference short
# ═══════════════════════════════════════════════════════════════

STYLE = {
    "output_width": 1080,
    "output_height": 1920,
    "fps": 30,
    "video_bitrate": "4M",
    "audio_bitrate": "192k",
    
    # Main video crop area (centered in vertical frame)
    "main_video_y_offset": 200,  # pixels from top where main video starts
    "main_video_height": 1300,   # height of the main video area
    
    # Caption style
    "caption_font": "Impact",
    "caption_fontsize_key": 72,
    "caption_fontsize_small": 48,
    "caption_color_key": "FFFF00",     # Yellow for key words
    "caption_color_small": "FFFFFF",   # White for connector words
    "caption_border_color": "000000",
    "caption_border_width": 4,
    "caption_y_position": 960,  # Center of screen
    
    # Top banner
    "banner_text_color": "00FF00",  # Green neon
    "banner_fontsize": 42,
    "banner_y": 80,
    
    # Color grading
    "contrast": 1.2,
    "saturation": 1.3,
    "brightness": 0.0,
}

# Small connector words that get smaller font
SMALL_WORDS = {"a", "an", "the", "is", "are", "was", "were", "be", "been",
               "am", "it", "in", "on", "at", "to", "of", "for", "and",
               "but", "or", "so", "if", "by", "up", "do", "my", "me",
               "he", "she", "we", "us", "no", "not", "you", "your", "i",
               "that", "this", "with", "from", "as", "than", "then",
               "just", "like", "what", "how", "when", "where", "who",
               "can", "will", "has", "have", "had", "would", "could",
               "should", "may", "might", "shall", "did", "does"}


def escape_ffmpeg_text(text: str) -> str:
    """Escape special characters for FFmpeg drawtext."""
    text = text.replace("\\", "\\\\")
    text = text.replace("'", "'\\''")
    text = text.replace(":", "\\:")
    text = text.replace("%", "%%")
    return text


def generate_ass_subtitles(words: List[Dict], clip_start: float, clip_end: float, 
                            output_path: str, banner_text: str = "") -> str:
    """
    Generate ASS subtitle file with kinetic captions matching reference style.
    Groups words into 2-4 word phrases with key word emphasis.
    """
    # Filter words within clip range
    clip_words = [w for w in words if w["start"] >= clip_start and w["end"] <= clip_end]
    
    if not clip_words:
        # Fallback: return empty ASS
        return _write_empty_ass(output_path)
    
    # Group words into 2-4 word phrases
    groups = []
    current_group = []
    
    for word in clip_words:
        current_group.append(word)
        clean = re.sub(r'[^\w]', '', word["word"]).lower()
        
        # Break group at 3-4 words, or at punctuation, or at natural phrase boundaries
        should_break = (
            len(current_group) >= 3 or
            word["word"].rstrip().endswith(('.', ',', '!', '?', ';', ':')) or
            (len(current_group) >= 2 and clean not in SMALL_WORDS)
        )
        
        if should_break:
            groups.append(current_group.copy())
            current_group = []
    
    if current_group:
        groups.append(current_group)
    
    # Build ASS file
    ass_lines = []
    ass_lines.append("[Script Info]")
    ass_lines.append("Title: Viral Short Captions")
    ass_lines.append("ScriptType: v4.00+")
    ass_lines.append(f"PlayResX: {STYLE['output_width']}")
    ass_lines.append(f"PlayResY: {STYLE['output_height']}")
    ass_lines.append("WrapStyle: 0")
    ass_lines.append("")
    ass_lines.append("[V4+ Styles]")
    ass_lines.append("Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding")
    # Main caption style — large, bold, yellow with black border
    ass_lines.append(f"Style: Caption,Impact,{STYLE['caption_fontsize_key']},&H00{STYLE['caption_color_key']},&H000000FF,&H00{STYLE['caption_border_color']},&H80000000,1,0,0,0,100,100,0,0,1,{STYLE['caption_border_width']},2,5,30,30,100,1")
    # Banner style — green neon at top
    ass_lines.append(f"Style: Banner,Impact,{STYLE['banner_fontsize']},&H00{STYLE['banner_text_color']},&H000000FF,&H00000000,&H80000000,1,0,0,0,100,100,2,0,1,3,0,8,30,30,{STYLE['banner_y']},1")
    ass_lines.append("")
    ass_lines.append("[Events]")
    ass_lines.append("Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text")
    
    # Add banner (persistent throughout clip)
    if banner_text:
        clip_dur = clip_end - clip_start
        banner_start = _format_ass_time(0)
        banner_end = _format_ass_time(clip_dur)
        escaped_banner = banner_text.replace("\\", "\\\\")
        ass_lines.append(f"Dialogue: 1,{banner_start},{banner_end},Banner,,0,0,0,,{escaped_banner}")
    
    # Add caption groups
    for group in groups:
        if not group:
            continue
        
        g_start = group[0]["start"] - clip_start
        g_end = group[-1]["end"] - clip_start
        
        # Ensure minimum display time
        if g_end - g_start < 0.3:
            g_end = g_start + 0.3
        
        # Build styled text — key words bigger, small words normal
        styled_parts = []
        for w in group:
            clean = re.sub(r'[^\w]', '', w["word"]).lower()
            word_text = w["word"]
            
            if clean in SMALL_WORDS:
                # Smaller white text for connectors
                styled_parts.append(
                    f"{{\\fs{STYLE['caption_fontsize_small']}\\c&H{STYLE['caption_color_small']}&}}{word_text}"
                )
            else:
                # Larger yellow text for key words  
                styled_parts.append(
                    f"{{\\fs{STYLE['caption_fontsize_key']}\\c&H{STYLE['caption_color_key']}&}}{word_text.upper()}"
                )
        
        text = " ".join(styled_parts)
        start_str = _format_ass_time(max(0, g_start))
        end_str = _format_ass_time(g_end)
        
        ass_lines.append(f"Dialogue: 0,{start_str},{end_str},Caption,,0,0,0,,{text}")
    
    ass_content = "\n".join(ass_lines) + "\n"
    
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(ass_content)
    
    return output_path


def _format_ass_time(seconds: float) -> str:
    """Format seconds to ASS timestamp H:MM:SS.CC"""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int((seconds % 1) * 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _write_empty_ass(output_path: str) -> str:
    """Write an empty ASS file."""
    with open(output_path, "w") as f:
        f.write("[Script Info]\nTitle: Empty\nScriptType: v4.00+\n")
    return output_path


def render_clip(clip: Dict, transcript_data: Dict, clip_index: int, 
                total_clips: int, banner_text: str = "") -> Optional[str]:
    """
    Render a single clip with the reference short style.
    Returns the output file path, or None on failure.
    """
    clip_id = clip.get("clip_id", f"clip_{clip_index+1:03d}")
    start = clip["start_time"]
    end = clip["end_time"]
    duration = clip["duration"]
    
    print(f"\n  [{clip_id}] ({clip_index+1}/{total_clips}) "
          f"@{int(start//60)}:{int(start%60):02d} — {duration:.0f}s")
    
    output_path = os.path.join(OUTPUT_DIR, f"{clip_id}.mp4")
    ass_path = os.path.join(OUTPUT_DIR, f"{clip_id}.ass")
    
    # Get word-level timestamps from transcript
    all_words = []
    for seg in transcript_data["segments"]:
        if seg["end"] < start or seg["start"] > end:
            continue
        if seg.get("words"):
            for w in seg["words"]:
                if w["start"] >= start - 0.5 and w["end"] <= end + 0.5:
                    all_words.append(w)
    
    # Generate ASS subtitles
    if not banner_text:
        banner_text = clip.get("title", "")[:40]
    
    generate_ass_subtitles(all_words, start, end, ass_path, banner_text)
    
    # Build FFmpeg command
    # The podcast is 1920x1080 (16:9). We need to:
    # 1. Create blurred grayscale background (scale up + blur + desaturate)
    # 2. Crop main video to center speaker area
    # 3. Overlay main on background
    # 4. Burn ASS subtitles
    # 5. Apply color grading
    
    ass_path_escaped = ass_path.replace("\\", "/").replace(":", "\\:")
    
    filter_complex = (
        # Input stream
        f"[0:v]trim=start={start}:end={end},setpts=PTS-STARTPTS[trimmed];"
        
        # Background: scale to fill 1080x1920, blur heavily, desaturate
        f"[trimmed]scale=1080:1920:force_original_aspect_ratio=increase,"
        f"crop=1080:1920,"
        f"gblur=sigma=30,"
        f"colorchannelmixer=rr=0.3:rg=0.3:rb=0.3:gr=0.3:gg=0.3:gb=0.3:br=0.3:bg=0.3:bb=0.3,"
        f"colorbalance=rs=-0.1:gs=-0.1:bs=-0.1[bg];"
        
        # Main video: crop to center portion and scale
        f"[trimmed]crop=ih*9/16:ih:iw/2-ih*9/32:0,"  # Crop center 9:16 from 16:9
        f"scale=1000:-1[main_scaled];"
        
        # Overlay main on background
        f"[bg][main_scaled]overlay=(W-w)/2:{STYLE['main_video_y_offset']}[composed];"
        
        # Color grading
        f"[composed]eq=contrast={STYLE['contrast']}:saturation={STYLE['saturation']}:brightness={STYLE['brightness']}[graded];"
        
        # Burn subtitles
        f"[graded]ass='{ass_path_escaped}'[final]"
    )
    
    cmd = [
        FFMPEG,
        "-i", PODCAST_PATH,
        "-filter_complex", filter_complex,
        "-map", "[final]",
        "-map", "0:a",
        "-ss", str(start),
        "-t", str(duration),
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "23",
        "-b:v", STYLE["video_bitrate"],
        "-maxrate", "5M",
        "-bufsize", "10M",
        "-c:a", "aac",
        "-b:a", STYLE["audio_bitrate"],
        "-ar", "44100",
        "-r", str(STYLE["fps"]),
        "-y",
        output_path,
    ]
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if result.returncode == 0 and os.path.exists(output_path):
            size_mb = os.path.getsize(output_path) / (1024 * 1024)
            print(f"    ✓ Rendered: {size_mb:.1f} MB")
            return output_path
        else:
            # Try simplified filter if complex one fails
            print(f"    ⚠ Complex filter failed, trying simplified...")
            return render_clip_simple(start, end, duration, ass_path, output_path)
    except subprocess.TimeoutExpired:
        print(f"    ✗ Timeout after 300s")
        return None
    except Exception as e:
        print(f"    ✗ Error: {e}")
        return None


def render_clip_simple(start: float, end: float, duration: float, 
                        ass_path: str, output_path: str) -> Optional[str]:
    """
    Simplified rendering if the complex filter fails.
    Uses a simpler crop + subtitle overlay approach.
    """
    ass_path_escaped = ass_path.replace("\\", "/").replace(":", "\\:")
    
    # Simpler approach: just crop center to 9:16, add subs
    filter_str = (
        f"crop=ih*9/16:ih:iw/2-ih*9/32:0,"
        f"scale=1080:1920,"
        f"eq=contrast={STYLE['contrast']}:saturation={STYLE['saturation']},"
        f"ass='{ass_path_escaped}'"
    )
    
    cmd = [
        FFMPEG,
        "-ss", str(start),
        "-i", PODCAST_PATH,
        "-t", str(duration),
        "-vf", filter_str,
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "23",
        "-c:a", "aac",
        "-b:a", STYLE["audio_bitrate"],
        "-r", str(STYLE["fps"]),
        "-y",
        output_path,
    ]
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if result.returncode == 0 and os.path.exists(output_path):
            size_mb = os.path.getsize(output_path) / (1024 * 1024)
            print(f"    ✓ Rendered (simple): {size_mb:.1f} MB")
            return output_path
        else:
            stderr_tail = result.stderr[-500:] if result.stderr else "no stderr"
            print(f"    ✗ Simple render also failed: {stderr_tail}")
            return None
    except Exception as e:
        print(f"    ✗ Simple render error: {e}")
        return None


def main():
    # Check if we should render specific clips or all
    clip_ids = sys.argv[1:] if len(sys.argv) > 1 else None
    
    print(f"[{time.strftime('%H:%M:%S')}] Loading data...")
    
    with open(TRANSCRIPT_PATH, "r", encoding="utf-8") as f:
        transcript_data = json.load(f)
    
    with open(VIRAL_MOMENTS_PATH, "r", encoding="utf-8") as f:
        viral_data = json.load(f)
    
    clips = viral_data["clips"]
    
    if clip_ids:
        clips = [c for c in clips if c["clip_id"] in clip_ids]
        print(f"  Rendering {len(clips)} specified clips")
    else:
        print(f"  Rendering all {len(clips)} clips")
    
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    
    results = []
    total = len(clips)
    
    for i, clip in enumerate(clips):
        banner = clip.get("title", "")[:40].upper()
        path = render_clip(clip, transcript_data, i, total, banner_text=banner)
        results.append({
            "clip_id": clip["clip_id"],
            "output_path": path,
            "success": path is not None,
            "start_time": clip["start_time"],
            "duration": clip["duration"],
            "score": clip["score"],
            "title": clip.get("title", ""),
        })
    
    # Summary
    success = sum(1 for r in results if r["success"])
    failed = sum(1 for r in results if not r["success"])
    
    print(f"\n{'='*60}")
    print(f"[{time.strftime('%H:%M:%S')}] RENDERING COMPLETE")
    print(f"  Success: {success}/{total}")
    print(f"  Failed: {failed}/{total}")
    
    # Save render report
    report_path = os.path.join(OUTPUT_DIR, "render_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump({
            "rendered_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "total_clips": total,
            "successful": success,
            "failed": failed,
            "clips": results,
        }, f, indent=2, ensure_ascii=False)
    
    print(f"  Report: {report_path}")
    
    if failed > 0:
        print(f"\nFailed clips:")
        for r in results:
            if not r["success"]:
                print(f"  - {r['clip_id']}: {r['title'][:60]}")

if __name__ == "__main__":
    main()
