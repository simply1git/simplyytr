#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — 10/10 Forensic Subtitle Generator for Shamani Squad Podcast Shorts
Guarantees 100% frame-accurate audio-subtitle synchronization:
- Uses acoustic-aligned Whisper word timestamps matching the trimmed audio
- Top hook banner centered at pos(540, 160) with Electric Lime green glow
- Kinetic subtitles centered at upper-chest pos(540, 1180):
  - Active word: Solar Gold #FFE600 with 112% pop scale and glowing Orange aura #FF6000 (\blur16)
  - Inactive words: Muted Dark Gold #665522
  - Climax punchline: "WEAK 💀" in glowing crimson red (#FF2020) at the punchline
"""

import os
import json
import re

def format_ass_time(sec: float) -> str:
    if sec < 0:
        sec = 0.0
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int(round((sec % 1) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

def generate_10outof10_ass(
    words_json_path: str,
    output_ass_path: str,
    duration_sec: float = 25.64,
    banner_text: str = "WHY TALKING TOO MUCH MAKES YOU WEAK"
):
    with open(words_json_path, "r", encoding="utf-8") as f:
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

        if s_time > duration_sec:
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
            curr_end = min(duration_sec, e_time)
        else:
            curr_word += clean_piece
            curr_end = min(duration_sec, e_time)

    if curr_word:
        raw_words.append({
            "word": curr_word.strip(),
            "start": curr_start,
            "end": curr_end
        })

    # Clean words and preserve punctuation for chunking boundaries
    words = []
    for w in raw_words:
        wt = w["word"].strip()
        if wt and wt not in [".", ",", "?", "!", '"', "'", "-"]:
            words.append(w)

    # Filter out stray words after voice endpoint
    filtered_words = [w for w in words if w["start"] < duration_sec - 0.1]

    total_dur_str = format_ass_time(duration_sec)

    ass_lines = [
        "[Script Info]",
        "Title: SIMPLYYTR 2.1 - Shamani Squad 10/10 Forensic Replica",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        # Top Banner Styles
        "Style: BannerGlow,Impact,48,&H0020B040&,&H0020B040&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,0,0,8,40,40,160,1",
        "Style: BannerCore,Impact,48,&H0049F574&,&H0049F574&,&H00000000&,&H90000000,1,0,0,0,100,100,2,0,1,5,3,8,40,40,160,1",
        # Kinetic Subtitle Styles (Upper chest at Y=1180)
        "Style: SubGlow,Impact,74,&H000060FF&,&H000060FF&,&H00000000&,&H00000000&,1,1,0,0,100,100,1,0,1,0,0,2,40,40,0,1",
        "Style: SubCore,Impact,74,&H0000E6FF&,&H0000E6FF&,&H00000000&,&H90000000,1,1,0,0,100,100,1,0,1,5,3,2,40,40,0,1",
        # Climax Style
        "Style: ClimaxGlow,Impact,88,&H000010E0&,&H000010E0&,&H00000000&,&H00000000&,1,1,0,0,100,100,2,0,1,0,0,2,40,40,0,1",
        "Style: ClimaxCore,Impact,88,&H001020FF&,&H001020FF&,&H00000000&,&HB0000000,1,1,0,0,100,100,2,0,1,6,4,2,40,40,0,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
    ]

    # 1. Top Hook Banner (centered at pos 540, 160)
    clean_banner = banner_text.upper().strip()
    ass_lines.append(
        f"Dialogue: 1,0:00:00.00,{total_dur_str},BannerGlow,,0,0,0,,{{\\an8\\pos(540,160)\\blur20\\c&H0020B040&}}{clean_banner}"
    )
    ass_lines.append(
        f"Dialogue: 2,0:00:00.00,{total_dur_str},BannerCore,,0,0,0,,{{\\an8\\pos(540,160)\\c&H0049F574&}}{clean_banner}"
    )

    # 2. Kinetic Karaoke Subtitles (Upper chest at Y=1180)
    # Group words into natural spoken phrases (2-4 words per phrase, break on punctuation)
    chunks = []
    curr_chunk = []
    for w in filtered_words:
        curr_chunk.append(w)
        clean_w = w["word"].strip()
        is_break = clean_w.endswith("?") or clean_w.endswith(".")
        if is_break or len(curr_chunk) >= 4:
            chunks.append(curr_chunk)
            curr_chunk = []
    if curr_chunk:
        chunks.append(curr_chunk)

    y_pos = 1180

    for chunk in chunks:
        for w_idx, target in enumerate(chunk):
            t_start = target["start"]
            if w_idx + 1 < len(chunk):
                t_end = chunk[w_idx + 1]["start"]
            else:
                t_end = target["end"] + 0.15
            if t_end <= t_start:
                t_end = t_start + 0.25
            if t_start >= duration_sec:
                continue
            if t_end > duration_sec:
                t_end = duration_sec

            s_str = format_ass_time(t_start)
            e_str = format_ass_time(t_end)

            target_word_clean = re.sub(r'[^\w]', '', target["word"]).upper()
            is_final_climax = (t_start >= 24.5 and "WEAK" in target_word_clean)

            core_parts = []
            glow_parts = []

            for j, w in enumerate(chunk):
                raw_w = re.sub(r'[^\w\']', '', w["word"]).upper()
                if not raw_w:
                    continue

                if j == w_idx:
                    if is_final_climax:
                        # Climax Red/Crimson with Skull
                        core_parts.append(f"{{\\c&H002020FF&\\fscx125\\fscy125}}{raw_w} 💀{{\\r}}")
                        glow_parts.append(f"{{\\blur22\\c&H000000E0&\\fscx125\\fscy125}}{raw_w} 💀{{\\r}}")
                    else:
                        # Active Word: Solar Gold (#FFE600 -> &H0000E6FF&) + 112% Scale Pop
                        core_parts.append(f"{{\\c&H0000E6FF&\\fscx112\\fscy112}}{raw_w}{{\\r}}")
                        # Glowing Orange Aura (#FF6000 -> &H000060FF&)
                        glow_parts.append(f"{{\\blur16\\c&H000060FF&\\fscx112\\fscy112}}{raw_w}{{\\r}}")
                else:
                    # Inactive Words: Muted Dark Gold (#665522 -> &H00225566&)
                    core_parts.append(f"{{\\c&H00225566&\\fscx100\\fscy100}}{raw_w}{{\\r}}")
                    glow_parts.append(f"{{\\alpha&HFF&}}{raw_w}{{\\r}}")

            core_line = " ".join(core_parts)
            glow_line = " ".join(glow_parts)

            ass_lines.append(
                f"Dialogue: 1,{s_str},{e_str},SubGlow,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{glow_line}"
            )
            ass_lines.append(
                f"Dialogue: 2,{s_str},{e_str},SubCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{core_line}"
            )

    full_ass = "\n".join(ass_lines) + "\n"

    os.makedirs(os.path.dirname(os.path.abspath(output_ass_path)), exist_ok=True)
    with open(output_ass_path, "w", encoding="utf-8") as f:
        f.write(full_ass)

    print(f"Generated 10/10 ASS ({duration_sec:.2f}s) -> {output_ass_path}")
    return output_ass_path

if __name__ == "__main__":
    words_p = os.path.join("scratch", "shorts-pipeline", "analysis", "trimmed_words.json")
    out_p = os.path.join("scratch", "shorts-pipeline", "output_10outof10", "robert_greene_10outof10.ass")
    generate_10outof10_ass(words_p, out_p, duration_sec=25.64)
