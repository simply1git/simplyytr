import os
import sys
import json
import subprocess
import time
import re
import argparse
from typing import Optional

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SUBTITLES_DIR = os.path.join(REPO_ROOT, "local_tools", "subtitles")
if SUBTITLES_DIR not in sys.path:
    sys.path.insert(0, SUBTITLES_DIR)
try:
    from subtitle_presets import generate_preset_ass, calculate_safe_margin_v, AVAILABLE_PRESETS
except ImportError:
    generate_preset_ass = None
    AVAILABLE_PRESETS = ["OPUS_PRO_POP", "SHAMANI_AMBER_GLOW", "SHAMANI_NEON_AMBER", "HYPERFRAMES_CLEAN_RAIL", "KARAOKE_SWEEP"]

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "output_10outof10")
PODCAST_PATH = ""
TRANSCRIPT_PATH = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "transcripts", "podcast_transcript.json")
MANIFEST_PATH = os.path.join(OUTPUT_DIR, "manifest_10outof10.json")

def clean_banner_text(banner: str) -> str:
    clean = re.sub(r'[^\w\s]', '', banner).strip().upper()
    return clean

def generate_golden_ass(words: list, start: float, end: float, banner_text: str, ass_path: str, is_split: bool = False, preset: str = "OPUS_PRO_POP"):
    framing = "SPLIT_50_50" if is_split else "AMBIENT_9_16"
    if generate_preset_ass is not None:
        generate_preset_ass(
            words=words,
            start_sec=start,
            end_sec=end,
            banner_text=banner_text,
            preset=preset,
            framing_mode=framing,
            ass_path=ass_path
        )
        return

    duration = end - start
    dur_m = int(duration // 60)
    dur_s = duration % 60
    dur_str = f"0:{dur_m:02d}:{dur_s:05.2f}"
    margin_v = 210 if is_split else 300
    clean_banner = clean_banner_text(banner_text)
    
    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        # Top Capsule Badge: Sleek dark rounded capsule, bold white font with yellow dot
        "Style: TopBadge,Arial,36,&H00FFFFFF&,&H00000000&,&H00000000&,&HA0000000,1,0,0,0,100,100,2,0,1,2,1,8,40,40,120,1",
        # Subtitle Core: Bold modern sans, 72pt, crisp white, deep 4px black border, Alignment=2 (Bottom Center), MarginV=520 (Chest Zone)
        f"Style: SubCore,Arial,72,&H00FFFFFF&,&H00000000&,&H00000000&,&H80000000,1,0,0,0,100,100,1,0,1,4,2,2,50,50,{margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        f"Dialogue: 1,0:00:00.00,{dur_str},TopBadge,,0,0,0,,{{\\c&H0000E6FF&}}● {{\\c&H00FFFFFF&}}{clean_banner}"
    ]
    
    # Group words into high-retention chunks of 2-3 words
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        chunk = words[i:i+chunk_size]
        for w_idx, target in enumerate(chunk):
            t_start = target["start"] - start
            if t_start < 0:
                t_start = 0.0
            t_end = chunk[w_idx + 1]["start"] - start if w_idx + 1 < len(chunk) else target["end"] - start + 0.15
            if t_end <= t_start:
                t_end = t_start + 0.25
            if t_start >= duration:
                continue
            if t_end > duration:
                t_end = duration
                
            m1 = int(t_start // 60)
            s1 = t_start % 60
            m2 = int(t_end // 60)
            s2 = t_end % 60
            s_str = f"0:{m1:02d}:{s1:05.2f}"
            e_str = f"0:{m2:02d}:{s2:05.2f}"
            
            parts = []
            for j, w in enumerate(chunk):
                w_str = w["word"].upper().strip()
                if j == w_idx:
                    # Active word in Golden Yellow #FFE600 (&H0000E6FF&) with 112% scale pop
                    parts.append(f"{{\\c&H0000E6FF&\\fscx112\\fscy112}}{w_str}{{\\r}}")
                else:
                    parts.append(f"{{\\c&H00FFFFFF&}}{w_str}{{\\r}}")
                    
            line_text = " ".join(parts)
            lines.append(f"Dialogue: 1,{s_str},{e_str},SubCore,,0,0,0,,{line_text}")
            
    with open(ass_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

def render_short(clip: dict, segments: list, preset: str = "SHAMANI_STUDIO_PRO", video_source: str = PODCAST_PATH, out_dir: str = OUTPUT_DIR, layout: Optional[str] = None, dynamic_zoom: bool = True) -> bool:
    cid = clip["id"]
    start = clip["start"]
    end = clip["end"]
    dur = end - start
    banner = clip.get("banner", clip.get("title", "PODCAST HIGHLIGHT"))

    # Match @RajShamani.Shorts crisp dark studio letterbox for SHAMANI_STUDIO_PRO or when learned from references
    chosen_layout = (layout or ("LETTERBOX_HOOK_TOP" if preset.upper().strip() == "SHAMANI_STUDIO_PRO" else "AMBIENT_9_16")).upper()
    framing_arg = "LETTERBOX_9_16" if "LETTERBOX" in chosen_layout else "AMBIENT_9_16"

    print(f"\n==========================================")
    print(f"Rendering {cid} ({dur:.1f}s) | Preset: '{preset}' | Layout: '{chosen_layout}' | DynamicZoom={dynamic_zoom} | Hook: '{banner}'")

    # 1. Gather words
    words = []
    for s in segments:
        if s["end"] >= start - 1.0 and s["start"] <= end + 1.0:
            for w in s.get("words", []):
                if w["start"] >= start and w["end"] <= end:
                    words.append(w)

    print(f"  Found {len(words)} transcript words")

    # 2. Write single-layer golden ASS with safe-zone positioning
    ass_path = os.path.join(out_dir, f"{cid}.ass")
    if generate_preset_ass is not None:
        generate_preset_ass(
            words=words,
            start_sec=start,
            end_sec=end,
            banner_text=banner,
            preset=preset,
            framing_mode=framing_arg,
            ass_path=ass_path,
        )
    else:
        generate_golden_ass(words, start, end, banner, ass_path, is_split=False, preset=preset)

    # 3. FFmpeg render with reference-paced subtle punch-in zooms
    out_mp4 = os.path.join(out_dir, f"{cid}.mp4")
    temp_mp4 = os.path.join(out_dir, f"{cid}_tmp.mp4")
    thumb_path = os.path.join(out_dir, f"{cid}_thumb.jpg")

    ass_escaped = os.path.abspath(ass_path).replace("\\", "/").replace(":", "\\:")

    if framing_arg == "LETTERBOX_9_16":
        if dynamic_zoom:
            crop_expr = (
                "crop='if(gte(mod(t\\,12)\\,6)\\,floor(min(iw\\,floor(ih*1080/900/2)*2)*0.92/2)*2\\,min(iw\\,floor(ih*1080/900/2)*2))':"
                "'if(gte(mod(t\\,12)\\,6)\\,floor(ih*0.92/2)*2\\,ih)':"
                "'(iw-ow)/2':'(ih-oh)/2'"
            )
        else:
            crop_expr = "crop=min(iw\\,floor(ih*1080/900/2)*2):ih:(iw-min(iw\\,floor(ih*1080/900/2)*2))/2:0"
        filter_complex = (
            f"[0:v]{crop_expr},"
            f"scale=1080:900:flags=lanczos,eq=contrast=1.12:saturation=1.16,"
            f"pad=1080:1920:0:560:black,ass='{ass_escaped}'[vgraded];"
            f"[0:a]volume=1.22[aout]"
        )
    else:
        if dynamic_zoom:
            fg_crop = (
                "crop='if(gte(mod(t\\,12)\\,6)\\,floor(min(iw\\,floor(ih*860/1080/2)*2)*0.92/2)*2\\,min(iw\\,floor(ih*860/1080/2)*2))':"
                "'if(gte(mod(t\\,12)\\,6)\\,floor(ih*0.92/2)*2\\,ih)':"
                "'(iw-ow)/2':'(ih-oh)/2'"
            )
        else:
            fg_crop = "crop=min(iw\\,floor(ih*860/1080/2)*2):ih:(iw-min(iw\\,floor(ih*860/1080/2)*2))/2:0"
        filter_complex = (
            f"[0:v]split=2[fg_src][bg_src];"
            f"[bg_src]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:5,eq=brightness=-0.32:saturation=0.3[bg];"
            f"[fg_src]{fg_crop},scale=1080:1400:flags=lanczos[fg];"
            f"[bg][fg]overlay=0:260,eq=contrast=1.18:saturation=1.25,ass='{ass_escaped}'[vgraded];"
            f"[0:a]volume=1.25[aout]"
        )
    
    cmd = [
        "ffmpeg", "-y",
        "-ss", str(start),
        "-t", str(dur),
        "-i", video_source,
        "-filter_complex", filter_complex,
        "-map", "[vgraded]",
        "-map", "[aout]",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "20",
        "-c:a", "aac",
        "-b:a", "192k",
        temp_mp4
    ]
    
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"  ✗ FFmpeg error: {res.stderr[-300:]}")
        return False
        
    if os.path.exists(temp_mp4):
        if os.path.exists(out_mp4):
            os.remove(out_mp4)
        os.rename(temp_mp4, out_mp4)
        
    render_time = time.time() - t0
    size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
    print(f"  ✓ Rendered {cid}.mp4 in {render_time:.1f}s ({size_mb:.2f} MB)")
    
    # 4. Generate high-res thumbnail at 2.5s
    subprocess.run([
        "ffmpeg", "-y",
        "-ss", "2.5",
        "-i", out_mp4,
        "-frames:v", "1",
        "-q:v", "2",
        thumb_path
    ], capture_output=True)
    
    return True

def render_dual_split(clip: dict, segments: list, preset: str = "OPUS_PRO_POP", video_source: str = PODCAST_PATH, out_dir: str = OUTPUT_DIR) -> bool:
    cid = clip["id"]
    start = clip["start"]
    end = clip["end"]
    dur = end - start
    banner = clip.get("banner", clip.get("title", "PODCAST HIGHLIGHT"))
    
    print(f"\n==========================================")
    print(f"Rendering REAL DUAL SPLIT 50/50 for {cid} ({dur:.1f}s) with Preset '{preset}'")
    
    # 1. Gather words
    words = []
    for s in segments:
        if s["end"] >= start - 1.0 and s["start"] <= end + 1.0:
            for w in s.get("words", []):
                if w["start"] >= start and w["end"] <= end:
                    words.append(w)
                    
    # 2. Write split ASS (with lower chest margin MarginV=210)
    split_ass_path = os.path.join(out_dir, f"{cid}_split.ass")
    generate_golden_ass(words, start, end, banner, split_ass_path, is_split=True, preset=preset)
    
    out_mp4 = os.path.join(out_dir, f"{cid}_split.mp4")
    temp_mp4 = os.path.join(out_dir, f"{cid}_split_tmp.mp4")
    
    ass_escaped = os.path.abspath(split_ass_path).replace("\\", "/").replace(":", "\\:")
    
    raj_clip = os.path.join(r"D:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis", "raj_reaction.mp4")
    use_external_reaction = os.path.exists(raj_clip)

    if use_external_reaction:
        filter_complex = (
            f"[0:v]scale=-2:1080:force_original_aspect_ratio=increase,crop=960:960:(iw-960)/2:60,scale=1080:960:flags=lanczos,eq=contrast=1.12:saturation=1.2[top_cam];"
            f"[1:v]scale=-2:1080:force_original_aspect_ratio=increase,crop=960:960:(iw-960)/2:60,scale=1080:960:flags=lanczos,eq=contrast=1.12:saturation=1.2[bot_cam];"
            f"[top_cam][bot_cam]vstack=inputs=2[stacked];"
            f"color=c=0x27272a:s=1080x4[sep];"
            f"[stacked][sep]overlay=0:958,ass='{ass_escaped}'[vgraded];"
            f"[0:a]volume=1.25[aout]"
        )
        cmd = [
            "ffmpeg", "-y",
            "-ss", str(start),
            "-t", str(dur),
            "-i", video_source,
            "-stream_loop", "-1",
            "-i", raj_clip,
            "-filter_complex", filter_complex,
            "-map", "[vgraded]",
            "-map", "[aout]",
            "-shortest",
            "-t", str(dur),
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-crf", "20",
            "-c:a", "aac",
            "-b:a", "192k",
            temp_mp4
        ]
    else:
        # Self-contained Dual-Angle / Speaker Split directly from source stream
        filter_complex = (
            f"[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,split=2[src_top][src_bot];"
            f"[src_top]crop=960:960:0:60,scale=1080:960:flags=lanczos,eq=contrast=1.12:saturation=1.2[top_cam];"
            f"[src_bot]crop=960:960:960:60,scale=1080:960:flags=lanczos,eq=contrast=1.12:saturation=1.2[bot_cam];"
            f"[top_cam][bot_cam]vstack=inputs=2[stacked];"
            f"color=c=0x27272a:s=1080x4[sep];"
            f"[stacked][sep]overlay=0:958,ass='{ass_escaped}'[vgraded];"
            f"[0:a]volume=1.25[aout]"
        )
        cmd = [
            "ffmpeg", "-y",
            "-ss", str(start),
            "-t", str(dur),
            "-i", video_source,
            "-filter_complex", filter_complex,
            "-map", "[vgraded]",
            "-map", "[aout]",
            "-t", str(dur),
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-crf", "20",
            "-c:a", "aac",
            "-b:a", "192k",
            temp_mp4
        ]
    
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"  ✗ FFmpeg error on split: {res.stderr[-300:]}")
        return False
        
    if os.path.exists(temp_mp4):
        if os.path.exists(out_mp4):
            os.remove(out_mp4)
        os.rename(temp_mp4, out_mp4)
        
    render_time = time.time() - t0
    size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
    print(f"  ✓ Rendered REAL SPLIT {cid}_split.mp4 in {render_time:.1f}s ({size_mb:.2f} MB)")
    
    # Frame check
    sample_frame = os.path.join(out_dir, f"{cid}_split_frame_3s.jpg")
    subprocess.run(["ffmpeg", "-y", "-ss", "3", "-i", out_mp4, "-frames:v", "1", "-q:v", "2", sample_frame], capture_output=True)
    print(f"  ✓ Extracted split sample frame: {sample_frame}")
    return True

def main():
    parser = argparse.ArgumentParser(description="SIMPLYYTR 2.1 — Subtitle Preset & Multi-Framing Renderer")
    parser.add_argument("--clip-id", type=str, default=None, help="Target clip ID to re-render (e.g. short_001_delusion)")
    parser.add_argument("--preset", type=str, default="OPUS_PRO_POP", choices=AVAILABLE_PRESETS, help="Subtitle typography preset")
    parser.add_argument("--framing-mode", type=str, default="ALL", choices=["ALL", "AMBIENT_9_16", "SPLIT_50_50"], help="Framing mode to render")
    parser.add_argument("--no-dynamic-zoom", action="store_true", help="Disable periodic documentary punch-zoom keyframes")
    parser.add_argument("--output-dir", type=str, default=OUTPUT_DIR, help="Output directory")
    parser.add_argument("--video-path", type=str, default=PODCAST_PATH, help="Source podcast video path")
    parser.add_argument("--transcript-path", type=str, default=TRANSCRIPT_PATH, help="Transcript JSON path")
    args = parser.parse_args()

    out_dir = args.output_dir
    os.makedirs(out_dir, exist_ok=True)

    print(f"Loading transcript from {args.transcript_path}...")
    with open(args.transcript_path, "r", encoding="utf-8") as f:
        tdata = json.load(f)
    segments = tdata.get("segments", [])
    
    print(f"Loading manifest...")
    candidate_manifests = [
        os.path.join(os.path.dirname(out_dir), "shorts_manifest.json"),
        os.path.join(out_dir, "shorts_manifest.json"),
        os.path.join(out_dir, "manifest_10outof10.json"),
        MANIFEST_PATH,
    ]
    manifest_p = next((p for p in candidate_manifests if os.path.exists(p)), None)
    shorts = []
    if manifest_p:
        with open(manifest_p, "r", encoding="utf-8") as f:
            mdata = json.load(f)
        shorts = mdata.get("shorts", [])
    elif args.clip_id:
        # Reconstruct from clip transcript if manifest absent
        ct_path = os.path.join(out_dir, f"{args.clip_id}_transcript.json")
        if os.path.exists(ct_path):
            with open(ct_path, "r", encoding="utf-8") as f:
                cues = json.load(f).get("cues", [])
            if cues:
                shorts = [{
                    "id": args.clip_id,
                    "start": float(cues[0].get("start", 0.0)),
                    "end": float(cues[-1].get("end", 30.0)),
                    "title": args.clip_id,
                    "banner": "KEY INSIGHT"
                }]
    
    if args.clip_id:
        target_shorts = [s for s in shorts if s["id"] == args.clip_id]
        if not target_shorts:
            print(f"Clip {args.clip_id} not found in manifest, searching by ID prefix...")
            target_shorts = [s for s in shorts if args.clip_id in s["id"]]
        if not target_shorts:
            print(f"Error: Clip {args.clip_id} not found.")
            sys.exit(1)
    else:
        target_shorts = shorts

    print(f"Found {len(target_shorts)} clip(s) to process with preset '{args.preset}'.")

    for short in target_shorts:
        use_zoom = not args.no_dynamic_zoom
        if args.framing_mode in ["ALL", "SPLIT_50_50"]:
            render_dual_split(short, segments, preset=args.preset, video_source=args.video_path, out_dir=out_dir)
        if args.framing_mode in ["ALL", "AMBIENT_9_16"]:
            render_short(short, segments, preset=args.preset, video_source=args.video_path, out_dir=out_dir, dynamic_zoom=use_zoom)

    print(f"\n✓ RE-RENDER COMPLETED FOR {len(target_shorts)} CLIP(S) USING PRESET {args.preset}!")

if __name__ == "__main__":
    main()
