#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — Multi-Style Viral Preset Master Renderer
Renders high-definition proof samples for each of the 6 viral short styles:
1. SHAMANI_NEON_AMBER (Forensic @shamani_squad replica: electric lime banner + amber glow + skull climax)
2. HORMOZI_BEAST_POP (Alex Hormozi & MrBeast 86pt rapid kinetic bounce with yellow & green bursts)
3. ALI_ABDAAL_CLEAN (Minimalist dark translucent pill with honey gold insight accent)
4. DOAC_CINEMATIC_DARK (Diary of a CEO dramatic Georgia serif italic with warm radiant copper)
5. VOX_DOCUMENTARY_ACCENT (Journalistic dossier look with neon yellow highlighter marker block)
6. KARAOKE_SWEEP_GRADIENT (Continuous fluid progressive cyan-to-gold karaoke sweep)
"""

import os
import sys
import json
import time
import subprocess
from PIL import Image

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SUBTITLES_DIR = os.path.join(REPO_ROOT, "local_tools", "subtitles")
if SUBTITLES_DIR not in sys.path:
    sys.path.insert(0, SUBTITLES_DIR)

from subtitle_presets import generate_preset_ass, AVAILABLE_PRESETS

RAW_VIDEO = os.path.join(os.path.expanduser("~"), 'Downloads', 'This Behaviour Is Making You Mentally Weaker _ Robert Greene _ Raj Shamani Clips_1080p.mp4')
TRIMMED_WORDS_JSON = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "analysis", "trimmed_words.json")
OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "output_10outof10")
WHOOSH_SFX = os.path.join(REPO_ROOT, ".agent", "skills", "media-use", "audio", "assets", "sfx", "whoosh-short.mp3")
BGM_PATH = os.path.join(REPO_ROOT, "scratch", "creative_poc_screen_spray", "sample_B", "ambient_tech_bed.wav")
BRAIN_DIR = os.path.join(os.path.expanduser("~"), '.gemini', 'antigravity', 'brain', '6001c81e-4bf9-401a-8214-4cd211d2f8f2')

# Calibrated Timestamps
RAW_START_SEC = 1.85   # Speech onset: Raj says "What are small behaviours..."
RAJ_RAW_END = 11.60    # Raj finishes "...desperate?"
ROB_RAW_START = 11.40  # Robert Greene begins "Always say less than necessary"
RAW_END_SEC = 27.49    # Robert Greene finishes "That makes you look weak." + 0.12s
XFADE_OFFSET = 9.55    # Handoff transition start (9.55s into the short)
XFADE_DUR = 0.20
FINAL_DURATION = 25.64 # Total length of the viral short
BANNER_TEXT = "WHY TALKING TOO MUCH MAKES YOU WEAK"

def parse_words():
    with open(TRIMMED_WORDS_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)

    transcription = data.get("transcription", [])
    raw_words = []
    curr_word = ""
    curr_start = None
    curr_end = None

    for item in transcription:
        t = item.get("text", "")
        offsets = item.get("offsets", {})
        s_time = offsets.get("from", 0) / 1000.0
        e_time = offsets.get("to", 0) / 1000.0

        if s_time > FINAL_DURATION:
            continue

        clean_piece = t.strip()
        if not clean_piece:
            continue

        if t.startswith(" ") or not curr_word:
            if curr_word:
                raw_words.append({
                    "word": curr_word.strip(),
                    "start": curr_start,
                    "end": curr_end
                })
            curr_word = clean_piece
            curr_start = max(0.0, s_time)
            curr_end = min(FINAL_DURATION, e_time)
        else:
            curr_word += clean_piece
            curr_end = min(FINAL_DURATION, e_time)

    if curr_word:
        raw_words.append({
            "word": curr_word.strip(),
            "start": curr_start,
            "end": curr_end
        })

    words = []
    for w in raw_words:
        wt = w["word"].strip()
        if wt and wt not in [".", ",", "?", "!", '"', "'", "-"]:
            words.append(w)

    return [w for w in words if w["start"] < FINAL_DURATION - 0.1]

def render_style_video(preset_name: str, words: list) -> str:
    print(f"\n=======================================================")
    print(f"[{time.strftime('%H:%M:%S')}] Rendering Master for Preset: {preset_name}")
    print(f"=======================================================")
    
    slug = preset_name.lower()
    ass_path = os.path.join(OUTPUT_DIR, f"robert_greene_{slug}.ass")
    out_mp4 = os.path.join(OUTPUT_DIR, f"robert_greene_{slug}.mp4")
    
    # 1. Generate frame-accurate ASS for preset
    generate_preset_ass(
        words=words,
        start_sec=0.0,
        end_sec=FINAL_DURATION,
        banner_text=BANNER_TEXT,
        preset=preset_name,
        framing_mode="FULL_BLEED_9_16",
        ass_path=ass_path
    )
    
    ass_escaped = os.path.abspath(ass_path).replace("\\", "/").replace(":", "\\:")
    
    # Distinct color grades per style
    if preset_name == "DOAC_CINEMATIC_DARK":
        color_grade = "eq=contrast=1.22:saturation=1.12:brightness=-0.01"
    elif preset_name == "VOX_DOCUMENTARY_ACCENT":
        color_grade = "eq=contrast=1.18:saturation=1.15:brightness=0.0"
    elif preset_name == "HORMOZI_BEAST_POP":
        color_grade = "eq=contrast=1.20:saturation=1.28:brightness=0.02"
    elif preset_name == "ALI_ABDAAL_CLEAN":
        color_grade = "eq=contrast=1.12:saturation=1.10:brightness=0.0"
    else:
        color_grade = "eq=contrast=1.16:saturation=1.22:brightness=0.01"
        
    filter_complex = (
        f"[0:v]trim=start={RAW_START_SEC}:end={RAJ_RAW_END},setpts=PTS-STARTPTS,crop=608:1080:620:0,scale=1080:1920:flags=lanczos,fps=30[vraj];"
        f"[0:v]trim=start={ROB_RAW_START}:end={RAW_END_SEC},setpts=PTS-STARTPTS,crop=608:1080:590:0,scale=1080:1920:flags=lanczos,fps=30[vrobert];"
        f"[vraj][vrobert]xfade=transition=hblur:duration={XFADE_DUR}:offset={XFADE_OFFSET}[vmerged];"
        f"[vmerged]{color_grade}[vgraded];"
        f"[vgraded]ass='{ass_escaped}'[vout];"
        f"[0:a]atrim=start={RAW_START_SEC}:end={RAW_END_SEC},asetpts=PTS-STARTPTS,highpass=f=80,equalizer=f=3000:t=q:w=1.5:g=2.5,loudnorm=I=-14:LRA=7:TP=-1.5[avoice];"
        f"[1:a]adelay=9550|9550,volume=0.85[asfx];"
        f"[2:a]atrim=start=0:end={FINAL_DURATION},asetpts=PTS-STARTPTS,afade=t=in:st=1.5:d=1.5,volume=0.15[abgm];"
        f"[avoice][asfx][abgm]amix=inputs=3:duration=first:dropout_transition=0,volume=1.05[aout]"
    )
    
    cmd = [
        "ffmpeg", "-y",
        "-i", RAW_VIDEO,
        "-i", WHOOSH_SFX,
        "-i", BGM_PATH,
        "-filter_complex", filter_complex,
        "-map", "[vout]",
        "-map", "[aout]",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "18",
        "-c:a", "aac",
        "-b:a", "192k",
        "-t", f"{FINAL_DURATION:.2f}",
        out_mp4
    ]
    
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"  ✗ FFmpeg error on {preset_name}: {res.stderr[-350:]}")
        return None
        
    dur = time.time() - t0
    size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
    print(f"  ✓ Rendered {os.path.basename(out_mp4)} in {dur:.1f}s ({size_mb:.2f} MB)")
    
    # Extract representative proof frame (at 14.0s during Robert Greene's "Always say less than necessary")
    proof_frame = os.path.join(BRAIN_DIR, f"proof_preset_{slug}_14s.jpg")
    subprocess.run([
        "ffmpeg", "-y",
        "-ss", "14.0",
        "-i", out_mp4,
        "-frames:v", "1",
        "-q:v", "2",
        proof_frame
    ], capture_output=True)
    
    if os.path.exists(proof_frame):
        print(f"  ✓ Extracted proof frame: {os.path.basename(proof_frame)}")
        
    return out_mp4

def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    os.makedirs(BRAIN_DIR, exist_ok=True)
    
    words = parse_words()
    print(f"Loaded {len(words)} aligned words from Whisper transcription.")
    
    target_presets = [
        "HORMOZI_BEAST_POP",
        "ALI_ABDAAL_CLEAN",
        "DOAC_CINEMATIC_DARK",
        "VOX_DOCUMENTARY_ACCENT",
        "KARAOKE_SWEEP_GRADIENT"
    ]
    
    rendered = {}
    # Shamani is already rendered as 10/10 master
    rendered["SHAMANI_NEON_AMBER"] = os.path.join(OUTPUT_DIR, "robert_greene_10outof10_master.mp4")
    
    # Extract proof frame for shamani if not yet extracted with standard naming
    shamani_proof = os.path.join(BRAIN_DIR, "proof_preset_shamani_neon_amber_14s.jpg")
    if not os.path.exists(shamani_proof) and os.path.exists(rendered["SHAMANI_NEON_AMBER"]):
        subprocess.run([
            "ffmpeg", "-y",
            "-ss", "14.0",
            "-i", rendered["SHAMANI_NEON_AMBER"],
            "-frames:v", "1",
            "-q:v", "2",
            shamani_proof
        ], capture_output=True)
        print(f"  ✓ Extracted proof frame: {os.path.basename(shamani_proof)}")
    
    for p in target_presets:
        mp4 = render_style_video(p, words)
        if mp4:
            rendered[p] = mp4
            
    print(f"\n=======================================================")
    print(f"All {len(rendered)} Preset Masters Rendered Successfully!")
    print(f"=======================================================")
    for p, path in rendered.items():
        mb = os.path.getsize(path) / (1024 * 1024)
        print(f"  • {p:<25} -> {os.path.basename(path)} ({mb:.2f} MB)")

if __name__ == "__main__":
    main()
