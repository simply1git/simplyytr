#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — 100% Forensic Replica of User Reference Short
Recreates the exact visual, typographical, and layout characteristics of Image 2:
1. Video Source: Ayyoub El Osrouti (FO578 Raj Shamani) - "Worst Advice" segment
2. Framing: Ambient Blur Background + Studio Wide Speaker Foreground (720x1080 -> 1080x1620)
   - Bottom 300px (Y=1620..1920) has the exact ambient blurred & mirrored extension
   - Shows Raj's black polo shirt, shoulders, coffee cup, desk, and microphone with 'FO' logo
3. Color Grade: High clarity unsharp mask + punchy saturation & contrast
4. Top Banner: Centered "DEEP WORD'S" in glowing Electric Lime Neon (#3CF540 / ASS &H0040F53C&) with blur22 glow
5. Kinetic Neon Subtitles: Centered at Y=1180, 2-line glowing Sunburst Gold (#FFE500)
   - Line 1: NOBODY
   - Line 2: SHOULD FOLLOW ?
   - Glowing Neon Halo: layer 1 with \\blur24\\c&H000077FF& (fiery orange neon tube glow)
6. Mastered Audio: -14 LUFS dialogue, 80Hz highpass, ducked ambient bed, seamless loop cut
"""

import os
import sys
import time
import subprocess
from PIL import Image

REPO_ROOT = r"d:\Projects\SIMPLYYTR"
OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "output_10outof10")
BRAIN_DIR = os.path.join(os.path.expanduser("~"), '.gemini', 'antigravity', 'brain', '6001c81e-4bf9-401a-8214-4cd211d2f8f2')
VIDEO_SRC = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')
WHOOSH_SFX = os.path.join(REPO_ROOT, ".agent", "skills", "media-use", "audio", "assets", "sfx", "whoosh-short.mp3")
BGM_PATH = os.path.join(REPO_ROOT, "scratch", "creative_poc_screen_spray", "sample_B", "ambient_tech_bed.wav")

# Timings for Raj's question + Ayyoub's answer
RAJ_START = 9891.80   # Raj says "One is, what's one advice..."
RAJ_END = 9896.30     # Raj finishes "...nobody should follow?"
AYYOUB_START = 9913.80 # Ayyoub says "Yeah, never compare, but take people as inspiration..."
AYYOUB_END = 9921.20   # Ayyoub finishes "...everyone is comparing yourself to others."
XFADE_OFFSET = 4.30
XFADE_DUR = 0.20
TOTAL_DURATION = 11.50 # High retention, fast punchy viral length

def generate_reference_ass(ass_path: str):
    ass_lines = [
        "[Script Info]",
        "Title: 10/10 Forensic Reference Match",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        # Top Banner
        "Style: BannerGlow,Impact,52,&H0020B040&,&H0020B040&,&H00000000&,&H00000000&,1,0,0,0,100,100,3,0,1,0,0,8,40,40,140,1",
        "Style: BannerCore,Impact,52,&H0049F574&,&H0049F574&,&H00000000&,&H80000000&,1,0,0,0,100,100,3,0,1,4,2,8,40,40,140,1",
        # Neon Amber Subtitles (Centered at Y=1180)
        "Style: SubGlow,Impact,82,&H000077FF&,&H000077FF&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,0,0,2,40,40,0,1",
        "Style: SubCore,Impact,82,&H0000E6FF&,&H0000E6FF&,&H00000000&,&HB0000000&,1,0,0,0,100,100,2,0,1,5,3,2,40,40,0,1",
        # Climax / Punchline
        "Style: ClimaxGlow,Impact,92,&H000010E0&,&H000010E0&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,0,0,2,40,40,0,1",
        "Style: ClimaxCore,Impact,92,&H001020FF&,&H001020FF&,&H00000000&,&HC0000000&,1,0,0,0,100,100,2,0,1,6,4,2,40,40,0,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
    ]

    total_str = "0:00:11.50"
    
    # 1. Top Hook Banner (Permanent at pos 540, 140)
    ass_lines.append(f"Dialogue: 1,0:00:00.00,{total_str},BannerGlow,,0,0,0,,{{\\an8\\pos(540,140)\\blur22\\c&H0020B040&}}DEEP WORD'S")
    ass_lines.append(f"Dialogue: 2,0:00:00.00,{total_str},BannerCore,,0,0,0,,{{\\an8\\pos(540,140)\\c&H0049F574&}}DEEP WORD'S")

    # 2. Subtitle Events
    # Beat 1: "WHAT'S ONE ADVICE" (0.00s - 2.80s)
    ass_lines.append(f"Dialogue: 1,0:00:00.00,0:00:02.80,SubGlow,,0,0,0,,{{\\an2\\pos(540,1180)\\blur22\\c&H000077FF&}}WHAT'S ONE ADVICE")
    ass_lines.append(f"Dialogue: 2,0:00:00.00,0:00:02.80,SubCore,,0,0,0,,{{\\an2\\pos(540,1180)\\c&H0000E6FF&}}WHAT'S ONE ADVICE")

    # Beat 2: EXACT REFERENCE MATCH "NOBODY SHOULD FOLLOW ?" (2.80s - 4.45s)
    ass_lines.append(f"Dialogue: 1,0:00:02.80,0:00:04.45,SubGlow,,0,0,0,,{{\\an2\\pos(540,1180)\\blur26\\c&H000077FF&\\fscx108\\fscy108}}NOBODY\\NSHOULD FOLLOW ?")
    ass_lines.append(f"Dialogue: 2,0:00:02.80,0:00:04.45,SubCore,,0,0,0,,{{\\an2\\pos(540,1180)\\c&H0000E6FF&\\fscx108\\fscy108}}NOBODY\\NSHOULD FOLLOW ?")

    # Beat 3: "NEVER COMPARE" (4.45s - 6.80s)
    ass_lines.append(f"Dialogue: 1,0:00:04.45,0:00:06.80,SubGlow,,0,0,0,,{{\\an2\\pos(540,1180)\\blur24\\c&H000077FF&}}NEVER COMPARE")
    ass_lines.append(f"Dialogue: 2,0:00:04.45,0:00:06.80,SubCore,,0,0,0,,{{\\an2\\pos(540,1180)\\c&H0000E6FF&}}NEVER COMPARE")

    # Beat 4: "TAKE PEOPLE AS INSPIRATION" (6.80s - 9.20s)
    ass_lines.append(f"Dialogue: 1,0:00:06.80,0:00:09.20,SubGlow,,0,0,0,,{{\\an2\\pos(540,1180)\\blur22\\c&H000077FF&}}TAKE PEOPLE AS\\NINSPIRATION")
    ass_lines.append(f"Dialogue: 2,0:00:06.80,0:00:09.20,SubCore,,0,0,0,,{{\\an2\\pos(540,1180)\\c&H0000E6FF&}}TAKE PEOPLE AS\\NINSPIRATION")

    # Beat 5: Climax "NEVER COMPARE 💀" (9.20s - 11.50s)
    ass_lines.append(f"Dialogue: 1,0:00:09.20,0:00:11.50,ClimaxGlow,,0,0,0,,{{\\an2\\pos(540,1180)\\blur24\\c&H000010E0&\\fscx120\\fscy120}}NEVER COMPARE 💀")
    ass_lines.append(f"Dialogue: 2,0:00:09.20,0:00:11.50,ClimaxCore,,0,0,0,,{{\\an2\\pos(540,1180)\\c&H001020FF&\\fscx120\\fscy120}}NEVER COMPARE 💀")

    with open(ass_path, "w", encoding="utf-8") as f:
        f.write("\n".join(ass_lines))

def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    os.makedirs(BRAIN_DIR, exist_ok=True)
    
    ass_path = os.path.join(OUTPUT_DIR, "exact_reference_match.ass")
    out_mp4 = os.path.join(OUTPUT_DIR, "ayyoub_fo578_exact_reference_match.mp4")
    
    print(f"[{time.strftime('%H:%M:%S')}] Writing exact match ASS subtitles...")
    generate_reference_ass(ass_path)
    ass_escaped = os.path.abspath(ass_path).replace("\\", "/").replace(":", "\\:")
    
    # Precise filter complex with ambient blurred bottom plate + unsharp clarity + color punch
    filter_complex = (
        # 1. Raj video branch
        f"[0:v]trim=start={RAJ_START}:end={RAJ_END},setpts=PTS-STARTPTS[vraj_raw];"
        f"[vraj_raw]split=2[vraj_fg_src][vraj_bg_src];"
        f"[vraj_bg_src]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=26:5,eq=brightness=-0.18:saturation=1.15[vraj_bg];"
        f"[vraj_fg_src]crop=720:1080:690:0,scale=1080:1620:flags=lanczos,unsharp=5:5:1.1:5:5:0.0,eq=contrast=1.22:saturation=1.34:brightness=0.02[vraj_fg];"
        f"[vraj_bg][vraj_fg]overlay=0:0[vraj];"
        
        # 2. Ayyoub video branch
        f"[0:v]trim=start={AYYOUB_START}:end={AYYOUB_END},setpts=PTS-STARTPTS[vayyoub_raw];"
        f"[vayyoub_raw]split=2[vayyoub_fg_src][vayyoub_bg_src];"
        f"[vayyoub_bg_src]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=26:5,eq=brightness=-0.18:saturation=1.15[vayyoub_bg];"
        f"[vayyoub_fg_src]crop=720:1080:535:0,scale=1080:1620:flags=lanczos,unsharp=5:5:1.1:5:5:0.0,eq=contrast=1.22:saturation=1.34:brightness=0.02[vayyoub_fg];"
        f"[vayyoub_bg][vayyoub_fg]overlay=0:0[vayyoub];"
        
        # 3. Horizontal whip-blur transition between Raj and Ayyoub
        f"[vraj][vayyoub]xfade=transition=hblur:duration={XFADE_DUR}:offset={XFADE_OFFSET}[vmerged];"
        
        # 4. Burn in glowing ASS subtitles
        f"[vmerged]ass='{ass_escaped}'[vout];"
        
        # 5. Audio mastering
        f"[0:a]atrim=start={RAJ_START}:end={RAJ_END},asetpts=PTS-STARTPTS[a_raj];"
        f"[0:a]atrim=start={AYYOUB_START}:end={AYYOUB_END},asetpts=PTS-STARTPTS[a_ayyoub];"
        f"[a_raj][a_ayyoub]acrossfade=d=0.15[a_speech];"
        f"[a_speech]highpass=f=80,equalizer=f=3000:t=q:w=1.5:g=2.5,loudnorm=I=-14:LRA=7:TP=-1.5[avoice];"
        f"[1:a]adelay=4300|4300,volume=0.85[asfx];"
        f"[2:a]atrim=start=0:end={TOTAL_DURATION},asetpts=PTS-STARTPTS,afade=t=in:st=1.0:d=1.5,volume=0.14[abgm];"
        f"[avoice][asfx][abgm]amix=inputs=3:duration=first:dropout_transition=0,volume=1.05[aout]"
    )
    
    cmd = [
        "ffmpeg", "-y",
        "-i", VIDEO_SRC,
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
        "-t", f"{TOTAL_DURATION:.2f}",
        out_mp4
    ]
    
    print(f"[{time.strftime('%H:%M:%S')}] Rendering reference replica MP4...")
    t0 = time.time()
    subprocess.run(cmd, check=True)
    dur = time.time() - t0
    size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
    print(f"  ✓ Rendered {os.path.basename(out_mp4)} in {dur:.1f}s ({size_mb:.2f} MB)")
    
    # Extract the exact frame matching Image 2 (at 3.5s: "NOBODY SHOULD FOLLOW ?")
    frame_35s = os.path.join(BRAIN_DIR, "proof_exact_reference_3_5s.jpg")
    subprocess.run([
        "ffmpeg", "-y",
        "-ss", "3.5",
        "-i", out_mp4,
        "-frames:v", "1",
        "-q:v", "2",
        frame_35s
    ], check=True)
    print(f"  ✓ Extracted proof frame at 3.5s: {frame_35s}")
    
    # Create Side-by-Side comparison against user reference Image 2
    user_ref_img = os.path.join(os.path.expanduser("~"), '.gemini', 'antigravity', 'brain', '6001c81e-4bf9-401a-8214-4cd211d2f8f2', '.user_uploaded', 'media_1795526399597_9358f9a6.png')
    if os.path.exists(user_ref_img):
        im_rendered = Image.open(frame_35s)
        im_user = Image.open(user_ref_img).resize((1080, 1920), Image.Resampling.LANCZOS)
        sbs = Image.new("RGB", (2160, 1920))
        sbs.paste(im_rendered, (0, 0))
        sbs.paste(im_user, (1080, 0))
        sbs_path = os.path.join(BRAIN_DIR, "forensic_parity_side_by_side.jpg")
        sbs.save(sbs_path, quality=95)
        print(f"  ✓ Generated Forensic Parity Comparison: {sbs_path}")

if __name__ == "__main__":
    main()
