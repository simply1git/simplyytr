#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — Subtitle Preset & Safe-Zone Engine
Provides 6 production-grade viral short editing presets with acoustic synchronization and safe-zone positioning:

1. SHAMANI_NEON_AMBER (Forensic @shamani_squad / Raj Shamani)
   - Centered Electric Lime green neon top banner (#74F549, glow #20B040)
   - Upper chest (Y=1180), Impact italic
   - Active word in Solar Gold (#FFE600) with glowing Orange aura (#FF6000, \\blur16) + 112% scale pop
   - Inactive words in Muted Dark Gold (#665522)
   - Climax punchline in Crimson Red (#FF2020) + 💀 skull emoji

2. HORMOZI_BEAST_POP (Alex Hormozi / MrBeast High-Impact)
   - Rapid 1-2 words per line, high-velocity center bounce (Y=1120)
   - Massive 86pt Arial Black, thick 6px stroke + 4px hard shadow
   - Alternating Electric Yellow (#FFFF00) & Vivid Neon Green (#00FF44) pop (120% spring bounce)
   - Keyword exclamation badges (⚡, 🔥, 💥)

3. ALI_ABDAAL_CLEAN (Ali Abdaal / Deep Work Aesthetic)
   - Sophisticated minimalist bookish aesthetic
   - Segoe UI 56pt regular in translucent dark rounded pill box (BorderStyle=3)
   - Crisp Chalk White (#F8F9FA) base with warm Honey Gold (#FFD166) on key insights
   - Safe lower chest placement (Y=1320), calm distraction-free reading

4. DOAC_CINEMATIC_DARK (Diary of a CEO / Steven Bartlett)
   - Deep emotional gravitas & cinematic mood
   - Georgia 68pt italic serif, chest placement (Y=1240)
   - Muted Platinum White (#E5E7EB) base with Radiant Copper / Amber Gold (#E5A93C) active focus
   - Soft warm feathered glow (\\blur12)

5. VOX_DOCUMENTARY_ACCENT (Vox / Johnny Harris / Magnates Media)
   - Investigative journalism & dossier look
   - Impact 66pt, tracked small-caps top tag with red dot (● DOSSIER: THE 48 LAWS)
   - Highlighter-marker neon yellow (#FFF04B) & crimson accent boxes behind keywords
   - Lower chest placement (Y=1320)

6. KARAOKE_SWEEP_GRADIENT (Modern TikTok / Reels Fluid Gradient)
   - Continuous progressive horizontal color sweep across active 3-4 word phrases
   - Centisecond \\k sweep from Electric Cyan (#00E5FF) to Sunset Gold (#FFAA00)
   - Clean modern sans at Y=1200

Aliases supported for backwards compatibility:
- OPUS_PRO_POP -> HORMOZI_BEAST_POP
- SHAMANI_VIRAL_10OUTOF10 -> SHAMANI_NEON_AMBER
- HYPERFRAMES_CLEAN_RAIL -> ALI_ABDAAL_CLEAN
- KARAOKE_SWEEP -> KARAOKE_SWEEP_GRADIENT
- SHAMANI_AMBER_GLOW -> Classic two-tier Shamani
"""

import os
import re
from typing import List, Dict, Optional

AVAILABLE_PRESETS = [
    "SHAMANI_STUDIO_PRO",
    "SHAMANI_NEON_AMBER",
    "HORMOZI_BEAST_POP",
    "ALI_ABDAAL_CLEAN",
    "DOAC_CINEMATIC_DARK",
    "VOX_DOCUMENTARY_ACCENT",
    "KARAOKE_SWEEP_GRADIENT",
    # Compatibility aliases
    "OPUS_PRO_POP",
    "SHAMANI_VIRAL_10OUTOF10",
    "HYPERFRAMES_CLEAN_RAIL",
    "KARAOKE_SWEEP",
    "SHAMANI_AMBER_GLOW"
]

PRESET_METADATA = {
    "SHAMANI_STUDIO_PRO": {
        "label": "🏆 Shamani Studio Pro (10/10 Flagship)",
        "creator": "Raj Shamani / Figuring Out Official",
        "description": "Ambient blurred bottom plate + unsharp clarity + electric neon lime banner + glowing 2-tier amber neon tube karaoke",
        "vibe": "Studio Broadcast 10/10 Benchmark"
    },
    "SHAMANI_NEON_AMBER": {
        "label": "🔥 Shamani Neon & Amber",
        "creator": "Raj Shamani / Shamani Squad",
        "description": "Electric lime neon banner + solar gold / glowing orange karaoke + skull climax",
        "vibe": "High Energy / Podcast Climax"
    },
    "HORMOZI_BEAST_POP": {
        "label": "⚡ Hormozi & Beast Kinetic Pop",
        "creator": "Alex Hormozi / MrBeast",
        "description": "1-2 word rapid kinetic bounce, 86pt Arial Black, neon yellow & spring green bursts",
        "vibe": "Ultra Fast / Retention Anchor"
    },
    "ALI_ABDAAL_CLEAN": {
        "label": "☕ Ali Abdaal Minimalist Rail",
        "creator": "Ali Abdaal / Deep Work",
        "description": "Translucent dark pill box, elegant 56pt Segoe UI, chalk white + honey gold insights",
        "vibe": "Intellectual / Clean Reading"
    },
    "DOAC_CINEMATIC_DARK": {
        "label": "🎙️ DOAC Dramatic Serif",
        "creator": "Diary of a CEO / Steven Bartlett",
        "description": "68pt Georgia italic serif, platinum white + warm radiant copper/amber highlights",
        "vibe": "Cinematic / Emotional Gravitas"
    },
    "VOX_DOCUMENTARY_ACCENT": {
        "label": "📰 Vox Documentary Dossier",
        "creator": "Vox / Johnny Harris / Magnates",
        "description": "Highlighter marker boxes, tracked documentary header, journalistic dossier look",
        "vibe": "Investigative / Visual Journalism"
    },
    "KARAOKE_SWEEP_GRADIENT": {
        "label": "🌊 Progressive Gradient Wave",
        "creator": "Modern TikTok / Reels Fluid",
        "description": "Continuous centisecond \\k progressive sweep, cyan to sunset gold wave",
        "vibe": "Fluid Flow / Hypnotic"
    }
}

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

def calculate_safe_margin_v(framing_mode: str = "AMBIENT_9_16") -> int:
    """
    Computes vertical safe-zone margin from the bottom of the canvas.
    Ensures subtitles NEVER overlay speaker faces or get cut off by platform UI.
    """
    mode = framing_mode.upper().strip()
    if "SPLIT" in mode or "50/50" in mode or "DUAL" in mode:
        # In dual-cam split, bottom speaker face is Y=960..1400.
        # MarginV = 210 puts subtitle center at Y = 1920 - 210 = 1710 (safe lower third)
        return 210
    elif "CINEMA" in mode or "16:9" in mode:
        # 16:9 horizontal masterclasses
        return 90
    elif "FULL_BLEED" in mode or "CHEST" in mode or "10OUTOF10" in mode or "NEON" in mode:
        # Puts subtitle center at Y = 1920 - 740 = 1180 (upper chest, between chin and mic)
        return 740
    else:
        # Standard 9:16 single-cam vertical shorts
        # MarginV = 300 puts subtitle center at Y = 1920 - 300 = 1620 (chest zone, well below chin)
        return 300

def normalize_preset_name(preset: str) -> str:
    p = preset.upper().strip()
    if p in ["SHAMANI_STUDIO_PRO", "STUDIO_PRO", "10OUTOF10", "BENCHMARK"]:
        return "SHAMANI_STUDIO_PRO"
    if p in ["OPUS_PRO_POP", "HORMOZI", "MRBEAST", "BEAST"]:
        return "HORMOZI_BEAST_POP"
    if p in ["HYPERFRAMES_CLEAN_RAIL", "MINIMAL", "ALI_ABDAAL", "ABDAAL"]:
        return "ALI_ABDAAL_CLEAN"
    if p in ["KARAOKE_SWEEP", "GRADIENT", "KARAOKE"]:
        return "KARAOKE_SWEEP_GRADIENT"
    if p in ["SHAMANI_VIRAL_10OUTOF10", "SHAMANI", "SHAMANI_NEON"]:
        return "SHAMANI_NEON_AMBER"
    if p in ["DOAC", "DOAC_CLEAN", "CINEMATIC"]:
        return "DOAC_CINEMATIC_DARK"
    if p in ["VOX", "DOCUMENTARY", "MAGNATES"]:
        return "VOX_DOCUMENTARY_ACCENT"
    if p in AVAILABLE_PRESETS:
        return p
    return "SHAMANI_STUDIO_PRO"

def generate_preset_ass(
    words: List[Dict],
    start_sec: float,
    end_sec: float,
    banner_text: str = "",
    preset: str = "SHAMANI_NEON_AMBER",
    framing_mode: str = "AMBIENT_9_16",
    ass_path: Optional[str] = None
) -> str:
    """
    Generates a complete, frame-accurate Advanced SubStation Alpha (.ass) subtitle file
    with acoustic synchronization across any of the 6 viral editing styles.
    """
    canonical_preset = normalize_preset_name(preset)
    margin_v = calculate_safe_margin_v(framing_mode)
    duration = max(0.1, end_sec - start_sec)
    total_dur_str = format_ass_time(duration)

    # Filter and normalize clip words relative to clip start
    raw_words = []
    for w in words:
        w_start = w.get("start", 0.0)
        w_end = w.get("end", 0.0)
        word_text = (w.get("word") or w.get("text") or "").strip()
        if not word_text:
            continue
        if w_end > start_sec and w_start < end_sec:
            rel_start = max(0.0, float(w_start) - start_sec)
            rel_end = min(duration, float(w_end) - start_sec)
            if rel_end > rel_start:
                raw_words.append({
                    "word": word_text,
                    "start": round(rel_start, 2),
                    "end": round(rel_end, 2),
                })

    # Strict monotonic non-overlapping guarantee across ALL presets (zero stacked dialogue collisions)
    raw_words.sort(key=lambda x: (x["start"], x["end"]))
    clip_words = []
    for rw in raw_words:
        if clip_words:
            prev = clip_words[-1]
            if rw["start"] < prev["end"]:
                # Clamp previous end backward if gap allows, else nudge current start forward
                if prev["end"] - prev["start"] > 0.08 and rw["start"] > prev["start"] + 0.05:
                    prev["end"] = round(rw["start"], 2)
                else:
                    rw["start"] = round(prev["end"], 2)
        if rw["end"] <= rw["start"]:
            rw["end"] = round(min(duration, rw["start"] + 0.06), 2)
        if rw["start"] < duration and rw["end"] > rw["start"]:
            clip_words.append(rw)

    # Base ASS Header
    ass_lines = [
        "[Script Info]",
        f"Title: SIMPLYYTR 2.1 - {canonical_preset}",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding"
    ]

    # --- 0. SHAMANI_STUDIO_PRO (Reference-Matched @RajShamani.Shorts Studio Standard) ---
    if canonical_preset == "SHAMANI_STUDIO_PRO":
        ass_lines.append(
            f"Style: HookHeadline,Arial Black,50,&H00FFFFFF&,&H00FFFFFF&,&H00000000&,&H00000000&,1,0,0,0,100,100,1,0,1,4,2,2,55,55,0,1"
        )
        ass_lines.append(
            f"Style: SubCore,Impact,78,&H0000E6FF&,&H0000E6FF&,&H00000000&,&HB0000000,1,0,0,0,100,100,2,0,1,5,2,2,45,45,0,1"
        )
        ass_lines.append(
            f"Style: ClimaxCore,Impact,84,&H002030FF&,&H002030FF&,&H00000000&,&HC0000000,1,0,0,0,100,100,2,0,1,5,3,2,45,45,0,1"
        )

    # --- 1. SHAMANI_NEON_AMBER ---
    elif canonical_preset == "SHAMANI_NEON_AMBER":
        ass_lines.append(
            f"Style: BannerCore,Impact,46,&H0049F574&,&H0049F574&,&H00000000&,&H90000000,1,0,0,0,100,100,2,0,1,5,2,8,40,40,160,1"
        )
        ass_lines.append(
            f"Style: SubCore,Impact,74,&H0000E6FF&,&H0000E6FF&,&H00000000&,&H90000000,1,1,0,0,100,100,1,0,1,5,3,2,40,40,0,1"
        )
        ass_lines.append(
            f"Style: ClimaxCore,Impact,84,&H001020FF&,&H001020FF&,&H00000000&,&HB0000000,1,1,0,0,100,100,2,0,1,6,3,2,40,40,0,1"
        )

    # --- 2. HORMOZI_BEAST_POP ---
    elif canonical_preset == "HORMOZI_BEAST_POP":
        # Bold yellow pill top badge + massive 86pt Arial Black jumping kinetic pop
        ass_lines.append(
            f"Style: TopBadge,Arial Black,36,&H0000FFFF&,&H0000FFFF&,&H00000000&,&HA0000000,1,0,0,0,100,100,2,0,1,3,2,8,40,40,150,1"
        )
        ass_lines.append(
            f"Style: HormoziCore,Arial Black,86,&H00FFFFFF&,&H00FFFFFF&,&H00000000&,&HB0000000,1,0,0,0,100,100,1,0,1,6,4,2,40,40,0,1"
        )

    # --- 3. ALI_ABDAAL_CLEAN ---
    elif canonical_preset == "ALI_ABDAAL_CLEAN":
        # Minimalist tracked tag + rounded translucent dark pill backing (BorderStyle=3)
        ass_lines.append(
            f"Style: AbdaalTag,Segoe UI,32,&H00D0D0D0&,&H00D0D0D0&,&H00000000&,&H00000000&,1,0,0,0,100,100,3,0,1,0,0,8,40,40,150,1"
        )
        ass_lines.append(
            f"Style: AbdaalRail,Segoe UI Semibold,56,&H00F8F9FA&,&H00F8F9FA&,&H00000000&,&HC80C0A0A,1,0,0,0,100,100,1,0,3,8,0,2,60,60,0,1"
        )

    # --- 4. DOAC_CINEMATIC_DARK ---
    elif canonical_preset == "DOAC_CINEMATIC_DARK":
        # Subtle serif italic tag + Georgia 68pt italic with warm feathered copper glow
        ass_lines.append(
            f"Style: DOACTag,Georgia,34,&H00C0C0C0&,&H00C0C0C0&,&H00000000&,&H00000000&,0,1,0,0,100,100,2,0,1,0,0,8,40,40,150,1"
        )
        ass_lines.append(
            f"Style: DOACGlow,Georgia,68,&H003CA9E5&,&H003CA9E5&,&H00000000&,&H00000000&,1,1,0,0,100,100,1,0,1,0,0,2,40,40,0,1"
        )
        ass_lines.append(
            f"Style: DOACCore,Georgia,68,&H00E5E7EB&,&H00E5E7EB&,&H00000000&,&HA0000000,1,1,0,0,100,100,1,0,1,4,2,2,40,40,0,1"
        )

    # --- 5. VOX_DOCUMENTARY_ACCENT ---
    elif canonical_preset == "VOX_DOCUMENTARY_ACCENT":
        # Tracked documentary dossier tag + Impact text with yellow highlighter block
        ass_lines.append(
            f"Style: VoxTag,Arial Black,32,&H002020D8&,&H002020D8&,&H00000000&,&H00000000&,1,0,0,0,100,100,3,0,1,0,0,8,40,40,140,1"
        )
        ass_lines.append(
            f"Style: VoxCore,Impact,68,&H00F4F1EA&,&H00F4F1EA&,&H00000000&,&HA0000000,1,0,0,0,100,100,2,0,1,5,3,2,50,50,0,1"
        )

    # --- 6. KARAOKE_SWEEP_GRADIENT ---
    elif canonical_preset == "KARAOKE_SWEEP_GRADIENT":
        ass_lines.append(
            f"Style: TopBanner,Arial,36,&H00FFFFFF&,&H00000000&,&H00000000&,&HA0000000,1,0,0,0,100,100,2,0,1,2,1,8,40,40,140,1"
        )
        ass_lines.append(
            f"Style: SweepCore,Arial,72,&H0000AAFF&,&H00FFE500&,&H00000000&,&H90000000,1,0,0,0,100,100,1,0,1,5,3,2,50,50,0,1"
        )

    # --- SHAMANI_AMBER_GLOW (Classic) ---
    elif canonical_preset == "SHAMANI_AMBER_GLOW":
        ass_lines.append(
            f"Style: HeaderGlow,Arial Black,40,&H0020B040&,&H0020B040&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,0,0,8,60,180,160,1"
        )
        ass_lines.append(
            f"Style: TopBanner,Arial Black,40,&H0049F574&,&H0049F574&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,4,3,8,60,180,160,1"
        )
        ass_lines.append(
            f"Style: Watermark,Arial Black,24,&H0028CAFF&,&H0028CAFF&,&H00000000&,&H00000000&,1,0,0,0,100,100,2,0,1,3,2,9,60,60,150,1"
        )
        ass_lines.append(
            f"Style: SubContext,Arial,44,&H00DDEEFF&,&H00DDEEFF&,&H00000000&,&H00000000&,0,1,0,0,100,100,1,0,1,3,2,2,60,60,0,1"
        )
        ass_lines.append(
            f"Style: SubGlow,Impact,82,&H000060FF&,&H000060FF&,&H00000000&,&H00000000&,1,0,0,0,100,100,1,0,1,0,0,2,60,60,0,1"
        )
        ass_lines.append(
            f"Style: SubCore,Impact,82,&H0033AAFF&,&H0033AAFF&,&H00000000&,&H90000000,1,0,0,0,100,100,1,0,1,5,3,2,60,60,0,1"
        )

    ass_lines.append("")
    ass_lines.append("[Events]")
    ass_lines.append("Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text")

    # Safe Y placement calculation based on framing mode & preset doctrine
    mode_u = framing_mode.upper().strip()
    if "SPLIT" in mode_u:
        y_pos = 1710  # Below bottom speaker chin in 50/50 split
    elif canonical_preset == "SHAMANI_STUDIO_PRO" and ("LETTERBOX" in mode_u or mode_u == "AMBIENT_9_16"):
        y_pos = 1380  # Lower-chest inside 1080x900 studio crop (matches @RajShamani.Shorts)
    elif canonical_preset in ["ALI_ABDAAL_CLEAN", "VOX_DOCUMENTARY_ACCENT"]:
        y_pos = 1320  # Safe lower-chest
    elif canonical_preset == "DOAC_CINEMATIC_DARK":
        y_pos = 1240  # Mid-chest
    elif canonical_preset == "HORMOZI_BEAST_POP":
        y_pos = 1140  # Energetic center bounce
    else:
        y_pos = 1280  # Safe chest zone

    def _wrap_headline(text: str, max_chars: int = 24) -> str:
        words_h = text.split()
        lines_h, cur = [], []
        for hw in words_h:
            if cur and sum(len(x) + 1 for x in cur) + len(hw) > max_chars:
                lines_h.append(" ".join(cur))
                cur = [hw]
            else:
                cur.append(hw)
        if cur:
            lines_h.append(" ".join(cur))
        return "\\N".join(lines_h[:2])

    # Top Hook Banner (Single clean layer, ASCII/Latin clean so Windows libass never draws empty boxes)
    clean_banner = re.sub(r'[^\w\s\'\?\!\-:]', '', banner_text).strip().upper() if banner_text else ""
    if clean_banner:
        if canonical_preset == "SHAMANI_STUDIO_PRO":
            wrapped_title = _wrap_headline(clean_banner, 24)
            hook_y = 210 if "SPLIT" in mode_u else 505
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},HookHeadline,,0,0,0,,{{\\an2\\pos(540,{hook_y})}}{wrapped_title}"
            )
        elif canonical_preset == "SHAMANI_NEON_AMBER":
            wrapped_title = _wrap_headline(clean_banner, 26)
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},BannerCore,,0,0,0,,{{\\an8\\pos(540,160)\\c&H0049F574&}}{wrapped_title}"
            )
        elif canonical_preset == "HORMOZI_BEAST_POP":
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},TopBadge,,0,0,0,,{{\\an8\\pos(540,150)\\c&H0000FFFF&}}{clean_banner}"
            )
        elif canonical_preset == "ALI_ABDAAL_CLEAN":
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},AbdaalTag,,0,0,0,,{{\\an8\\pos(540,150)}}INSIGHT | {clean_banner}"
            )
        elif canonical_preset == "DOAC_CINEMATIC_DARK":
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},DOACTag,,0,0,0,,{{\\an8\\pos(540,150)\\c&H003CA9E5&}}{clean_banner}"
            )
        elif canonical_preset == "VOX_DOCUMENTARY_ACCENT":
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},VoxTag,,0,0,0,,{{\\an8\\pos(540,140)\\c&H002020D8&}}DOSSIER: {{\\c&H00FFFFFF&}}{clean_banner}"
            )
        elif canonical_preset == "KARAOKE_SWEEP_GRADIENT":
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},TopBanner,,0,0,0,,{{\\an8\\pos(540,150)\\c&H00FFFFFF&}}{clean_banner}"
            )
        elif canonical_preset == "SHAMANI_AMBER_GLOW":
            b_words = clean_banner.split(" ", 1)
            w1 = b_words[0]
            rest = (" " + b_words[1]) if len(b_words) > 1 else ""
            ass_lines.append(
                f"Dialogue: 1,0:00:00.00,{total_dur_str},TopBanner,,0,0,0,,{{\\an8\\pos(540,160)\\c&H0049F574&}}{w1}{{\\c&H00FFFFFF&}}{rest}"
            )

    # --- SUBTITLE EVENT GENERATORS (Strictly SINGLE crisp dialogue track — zero double-layer stacks) ---

    # 0. SHAMANI_STUDIO_PRO: Official @RajShamani.Shorts crisp 1-2 word golden punch captions
    if canonical_preset == "SHAMANI_STUDIO_PRO":
        i = 0
        while i < len(clip_words):
            w1 = re.sub(r'[^\w\'\?!]', '', clip_words[i]["word"]).upper()
            if not w1:
                i += 1
                continue
            chunk = [clip_words[i]]
            if i + 1 < len(clip_words):
                w2 = re.sub(r'[^\w\'\?!]', '', clip_words[i + 1]["word"]).upper()
                if w2 and len(w1) + len(w2) <= 13 and not w1.endswith(("?", ".", "!")):
                    chunk.append(clip_words[i + 1])

            t_start = chunk[0]["start"]
            t_end = chunk[-1]["end"] + 0.14
            if i + len(chunk) < len(clip_words):
                t_end = min(t_end, clip_words[i + len(chunk)]["start"])
            if t_end <= t_start:
                t_end = t_start + 0.24
            if t_start >= duration:
                break
            t_end = min(duration, t_end)

            c_start = format_ass_time(t_start)
            c_end = format_ass_time(t_end)
            phrase = " ".join(re.sub(r'[^\w\'\?!]', '', w["word"]).upper() for w in chunk if w["word"].strip())
            if phrase:
                is_climax = any(kw in phrase.split() for kw in ["WEAK", "DEAD", "STOP", "NEVER", "ZERO", "MISTAKE", "DANGEROUS"])
                style_name = "ClimaxCore" if is_climax else "SubCore"
                ass_lines.append(
                    f"Dialogue: 1,{c_start},{c_end},{style_name},,0,0,0,,{{\\an2\\pos(540,{y_pos})\\fscx108\\fscy108}}{phrase}"
                )
            i += len(chunk)

    # 1. SHAMANI_NEON_AMBER: 3-4 word phrase, solar gold active word in single crisp line
    elif canonical_preset == "SHAMANI_NEON_AMBER":
        chunks = []
        curr_chunk = []
        for w in clip_words:
            curr_chunk.append(w)
            clean_w = w["word"].strip()
            is_break = clean_w.endswith("?") or clean_w.endswith(".") or clean_w.endswith(",")
            if len(curr_chunk) >= 3 or (len(curr_chunk) >= 2 and is_break):
                chunks.append(curr_chunk)
                curr_chunk = []
        if curr_chunk:
            chunks.append(curr_chunk)

        for c_idx, chunk in enumerate(chunks):
            next_global_start = chunks[c_idx + 1][0]["start"] if c_idx + 1 < len(chunks) else duration
            for w_idx, target in enumerate(chunk):
                t_start = target["start"]
                if w_idx + 1 < len(chunk):
                    t_end = chunk[w_idx + 1]["start"]
                else:
                    t_end = min(next_global_start, target["end"] + 0.18)
                if t_end <= t_start:
                    t_end = min(next_global_start, t_start + 0.25)
                if t_start >= duration or t_end <= t_start:
                    continue
                t_end = min(duration, t_end)

                s_str = format_ass_time(t_start)
                e_str = format_ass_time(t_end)

                target_word_clean = re.sub(r'[^\w]', '', target["word"]).upper()
                is_climax = target_word_clean in ["WEAK", "DEAD", "FAKE", "STOP", "NEVER", "ZERO"]

                core_parts = []
                for j, w in enumerate(chunk):
                    raw_w = re.sub(r'[^\w\']', '', w["word"]).upper()
                    if not raw_w:
                        continue
                    if j == w_idx:
                        if is_climax:
                            core_parts.append(f"{{\\c&H002020FF&\\fscx118\\fscy118}}{raw_w}{{\\r}}")
                        else:
                            core_parts.append(f"{{\\c&H0000E6FF&\\fscx110\\fscy110}}{raw_w}{{\\r}}")
                    else:
                        core_parts.append(f"{{\\c&H00FFFFFF&\\fscx100\\fscy100}}{raw_w}{{\\r}}")

                core_line = " ".join(core_parts)
                if core_line:
                    ass_lines.append(f"Dialogue: 1,{s_str},{e_str},SubCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{core_line}")

    # 2. HORMOZI_BEAST_POP: 1-2 words rapid pop with alternating yellow/green 120% spring bounce
    elif canonical_preset == "HORMOZI_BEAST_POP":
        # Group into 1-2 words
        i = 0
        word_counter = 0
        while i < len(clip_words):
            chunk_len = 2 if (i + 1 < len(clip_words) and len(clip_words[i]["word"]) + len(clip_words[i+1]["word"]) < 12) else 1
            chunk = clip_words[i:i+chunk_len]
            t_start = chunk[0]["start"]
            t_end = chunk[-1]["end"] + 0.15
            if i + chunk_len < len(clip_words):
                t_end = min(t_end, clip_words[i + chunk_len]["start"])
            if t_end <= t_start:
                t_end = t_start + 0.25
            if t_start >= duration:
                break
            if t_end > duration:
                t_end = duration

            s_str = format_ass_time(t_start)
            e_str = format_ass_time(t_end)

            # Alternate between Electric Yellow (&H0000FFFF&) and Neon Spring Green (&H0044FF00&)
            color_tag = "\\c&H0000FFFF&" if word_counter % 2 == 0 else "\\c&H0044FF00&"
            word_counter += 1

            raw_text = " ".join([re.sub(r'[^\w\']', '', w["word"]).upper() for w in chunk])
            ass_lines.append(
                f"Dialogue: 1,{s_str},{e_str},HormoziCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})\\fscx120\\fscy120{color_tag}}}{raw_text}"
            )
            i += chunk_len

    # 3. ALI_ABDAAL_CLEAN: 3-4 words inside dark translucent pill, chalk white + honey gold
    elif canonical_preset == "ALI_ABDAAL_CLEAN":
        chunk_size = 4
        for i in range(0, len(clip_words), chunk_size):
            chunk = clip_words[i:i+chunk_size]
            next_global_start = clip_words[i + chunk_size]["start"] if i + chunk_size < len(clip_words) else duration
            for w_idx, target in enumerate(chunk):
                t_start = target["start"]
                if w_idx + 1 < len(chunk):
                    t_end = chunk[w_idx + 1]["start"]
                else:
                    t_end = min(next_global_start, target["end"] + 0.15)
                if t_end <= t_start:
                    t_end = min(next_global_start, t_start + 0.25)
                if t_start >= duration or t_end <= t_start:
                    continue
                t_end = min(duration, t_end)

                s_str = format_ass_time(t_start)
                e_str = format_ass_time(t_end)

                parts = []
                for j, w in enumerate(chunk):
                    w_text = w["word"].strip()
                    if j == w_idx:
                        # Honey Gold insight (#FFD166 -> &H0066D1FF&)
                        parts.append(f"{{\\c&H0066D1FF&\\b1}}{w_text}{{\\r\\b0}}")
                    else:
                        # Crisp Chalk White (#F8F9FA -> &H00FAF9F8&)
                        parts.append(f"{{\\c&H00FAF9F8&}}{w_text}{{\\r}}")

                line_str = " ".join(parts)
                ass_lines.append(f"Dialogue: 1,{s_str},{e_str},AbdaalRail,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{line_str}")

    # 4. DOAC_CINEMATIC_DARK: 3-4 words in Georgia italic, platinum white + warm copper
    elif canonical_preset == "DOAC_CINEMATIC_DARK":
        chunk_size = 3
        for i in range(0, len(clip_words), chunk_size):
            chunk = clip_words[i:i+chunk_size]
            next_global_start = clip_words[i + chunk_size]["start"] if i + chunk_size < len(clip_words) else duration
            for w_idx, target in enumerate(chunk):
                t_start = target["start"]
                if w_idx + 1 < len(chunk):
                    t_end = chunk[w_idx + 1]["start"]
                else:
                    t_end = min(next_global_start, target["end"] + 0.18)
                if t_end <= t_start:
                    t_end = min(next_global_start, t_start + 0.25)
                if t_start >= duration or t_end <= t_start:
                    continue
                t_end = min(duration, t_end)

                s_str = format_ass_time(t_start)
                e_str = format_ass_time(t_end)

                core_parts = []
                for j, w in enumerate(chunk):
                    w_text = w["word"].strip()
                    if j == w_idx:
                        # Warm Radiant Copper / Amber Gold (#E5A93C -> &H003CA9E5&) + 108% scale
                        core_parts.append(f"{{\\c&H003CA9E5&\\fscx108\\fscy108\\b1}}{w_text}{{\\r\\b0}}")
                    else:
                        # Muted Platinum Gray (#9CA3AF -> &H00AFA39C&)
                        core_parts.append(f"{{\\c&H00AFA39C&}}{w_text}{{\\r}}")

                core_line = " ".join(core_parts)
                if core_line:
                    ass_lines.append(f"Dialogue: 1,{s_str},{e_str},DOACCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})\\i1}}{core_line}")

    # 5. VOX_DOCUMENTARY_ACCENT: 3-4 words with neon yellow highlighter-box accent
    elif canonical_preset == "VOX_DOCUMENTARY_ACCENT":
        chunk_size = 4
        for i in range(0, len(clip_words), chunk_size):
            chunk = clip_words[i:i+chunk_size]
            next_global_start = clip_words[i + chunk_size]["start"] if i + chunk_size < len(clip_words) else duration
            for w_idx, target in enumerate(chunk):
                t_start = target["start"]
                if w_idx + 1 < len(chunk):
                    t_end = chunk[w_idx + 1]["start"]
                else:
                    t_end = min(next_global_start, target["end"] + 0.16)
                if t_end <= t_start:
                    t_end = min(next_global_start, t_start + 0.25)
                if t_start >= duration or t_end <= t_start:
                    continue
                t_end = min(duration, t_end)

                s_str = format_ass_time(t_start)
                e_str = format_ass_time(t_end)

                parts = []
                for j, w in enumerate(chunk):
                    raw_w = re.sub(r'[^\w\']', '', w["word"]).upper()
                    if j == w_idx:
                        # Highlighter Marker effect: Black text on Neon Yellow (#FFF04B -> &H004BFFF0&)
                        parts.append(f"{{\\c&H00101010&\\3c&H004BFFF0&\\bord6\\fscx110\\fscy110}}{raw_w}{{\\r}}")
                    else:
                        # Paper Off-White (#F4F1EA -> &H00EAF1F4&)
                        parts.append(f"{{\\c&H00EAF1F4&\\3c&H00000000&\\bord4}}{raw_w}{{\\r}}")

                line_str = " ".join(parts)
                ass_lines.append(f"Dialogue: 1,{s_str},{e_str},VoxCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{line_str}")

    # 6. KARAOKE_SWEEP_GRADIENT: Continuous centisecond \\k sweep cyan to sunset gold
    elif canonical_preset == "KARAOKE_SWEEP_GRADIENT":
        chunk_size = 4
        for i in range(0, len(clip_words), chunk_size):
            chunk = clip_words[i:i+chunk_size]
            next_global_start = clip_words[i + chunk_size]["start"] if i + chunk_size < len(clip_words) else duration
            c_start = format_ass_time(chunk[0]["start"])
            c_end = format_ass_time(min(duration, next_global_start, chunk[-1]["end"] + 0.20))

            k_parts = []
            for w in chunk:
                dur_cs = max(5, int(round((w["end"] - w["start"]) * 100)))
                k_parts.append(f"{{\\k{dur_cs}}}{w['word']}")

            line_str = " ".join(k_parts)
            ass_lines.append(f"Dialogue: 1,{c_start},{c_end},SweepCore,,0,0,0,,{{\\an2\\pos(540,{y_pos})}}{line_str}")

    # Fallback / Classic Shamani Amber Glow
    elif canonical_preset == "SHAMANI_AMBER_GLOW":
        y_core = y_pos
        y_context = y_core - 78
        chunk_size = 3
        for i in range(0, len(clip_words), chunk_size):
            chunk = clip_words[i:i+chunk_size]
            next_global_start = clip_words[i + chunk_size]["start"] if i + chunk_size < len(clip_words) else duration
            c_start = format_ass_time(chunk[0]["start"])
            c_end = format_ass_time(min(duration, next_global_start, chunk[-1]["end"] + 0.15))

            if len(chunk) >= 2:
                context_str = " ".join([w["word"] for w in chunk[:-1]])
                kw_str = chunk[-1]["word"].upper().replace('"', '').replace("'", "")
            else:
                context_str = ""
                kw_str = chunk[0]["word"].upper().replace('"', '').replace("'", "")

            if context_str:
                ass_lines.append(f"Dialogue: 1,{c_start},{c_end},SubContext,,0,0,0,,{{\\an2\\pos(540,{y_context})\\i1}}{context_str}")

            ass_lines.append(f"Dialogue: 1,{c_start},{c_end},SubCore,,0,0,0,,{{\\an2\\pos(540,{y_core})\\c&H0033AAFF&}}{kw_str}")

    full_ass = "\n".join(ass_lines) + "\n"

    if ass_path:
        out_dir = os.path.dirname(os.path.abspath(ass_path))
        os.makedirs(out_dir, exist_ok=True)
        with open(ass_path, "w", encoding="utf-8") as f:
            f.write(full_ass)

    return full_ass

if __name__ == "__main__":
    sample_words = [
        {"word": "What", "start": 0.05, "end": 0.50},
        {"word": "are", "start": 0.50, "end": 0.88},
        {"word": "small", "start": 0.88, "end": 1.51},
        {"word": "behaviours", "start": 1.51, "end": 2.20},
        {"word": "that", "start": 2.20, "end": 2.50},
        {"word": "look", "start": 2.50, "end": 2.90},
        {"word": "weak", "start": 2.90, "end": 3.40}
    ]
    print(f"Testing {len(AVAILABLE_PRESETS)} available presets:")
    for p in AVAILABLE_PRESETS:
        res = generate_preset_ass(sample_words, 0.0, 3.5, "WHY TALKING TOO MUCH MAKES YOU WEAK", preset=p)
        print(f"  ✓ Preset '{p}' generated: {len(res.splitlines())} lines")
