"""
Pinnacle Transcript & Subtitle Engine
Generates millisecond-accurate word-level JSON transcripts, SRT captions,
and broadcast-grade ASS spoken dialogue subtitles for all long clips and viral shorts.
"""

import os
import json
import re

SCRATCH_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRANSCRIPTS_DIR = os.path.join(SCRATCH_DIR, "transcripts")
ANALYSIS_DIR = os.path.join(SCRATCH_DIR, "analysis")
LONG_CLIPS_DIR = os.path.join(SCRATCH_DIR, "output", "long_clips")
SHORTS_DIR = os.path.join(SCRATCH_DIR, "output_10outof10")
EPISODES_DIR = os.path.join(SCRATCH_DIR, "episodes")

def format_ass_time(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int(round((seconds - int(seconds)) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

def format_srt_time(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    ms = int(round((seconds - int(seconds)) * 1000))
    if ms >= 1000:
        ms = 999
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def split_segment_into_broadcast_cues(segment_words, seg_start_rel, seg_end_rel, max_words=7, max_chars=36):
    """
    Split a segment of words into clean, bite-sized broadcast caption lines.
    """
    if not segment_words:
        return []
    
    cues = []
    current_words = []
    cue_start = None
    
    for w in segment_words:
        w_text = w.get("word", "").strip()
        if not w_text:
            continue
        w_start = round(w.get("start", 0) - seg_start_rel, 2)
        w_end = round(w.get("end", 0) - seg_start_rel, 2)
        
        if cue_start is None:
            cue_start = max(0.0, w_start)
            
        current_words.append({
            "word": w_text,
            "start": max(0.0, w_start),
            "end": max(0.0, w_end)
        })
        
        current_len = sum(len(x["word"]) + 1 for x in current_words)
        # Check if punctuation ends sentence or max words reached
        is_punct = w_text.endswith((".", "?", "!", ":", ";", "--"))
        is_comma = w_text.endswith(",") and len(current_words) >= 4
        
        if len(current_words) >= max_words or current_len >= max_chars or is_punct or is_comma:
            cue_end = max(cue_start + 0.6, w_end)
            cues.append({
                "start": round(cue_start, 2),
                "end": round(cue_end, 2),
                "text": " ".join(x["word"] for x in current_words),
                "words": current_words
            })
            current_words = []
            cue_start = None
            
    if current_words:
        cue_end = max(cue_start + 0.5, current_words[-1]["end"])
        cues.append({
            "start": round(cue_start, 2),
            "end": round(cue_end, 2),
            "text": " ".join(x["word"] for x in current_words),
            "words": current_words
        })
        
    return cues

def generate_broadcast_ass(clip_id, title, guest, cues, duration_sec):
    """
    Generates broadcast-grade 16:9 lower-third subtitles with dialogue text,
    guest lower-third intro bar, and teaser badge.
    """
    header = f"""[Script Info]
Title: {title}
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: BroadcastSub,Montserrat,28,&H00FFFFFF&,&H00FFFFFF&,&H00000000&,&H80000000,-1,0,0,0,100,100,1,0,1,1.8,1.5,2,80,80,68,1
Style: BroadcastSubGold,Montserrat,28,&H0000F0FF&,&H0000F0FF&,&H00000000&,&H80000000,-1,0,0,0,100,100,1,0,1,1.8,1.5,2,80,80,68,1
Style: TeaserBadge,Montserrat,18,&H00E0E0E0&,&H00E0E0E0&,&H00000000&,&H90000000,-1,0,0,0,100,100,2,0,1,1.2,1,7,80,80,60,1
Style: LowerThirdBar,Montserrat,26,&H00FFFFFF&,&H00FFFFFF&,&H00000000&,&HA0000000,-1,0,0,0,100,100,2,0,1,2,2,1,100,100,70,1
Style: LowerThirdSub,Arial,17,&H0026A7FF&,&H0026A7FF&,&H00000000&,&H00000000,0,1,0,0,100,100,1,0,1,1,1,1,100,100,42,1
Style: Watermark,Arial,15,&H70A0A0A0&,&H70A0A0A0&,&H00000000&,&H00000000,0,0,0,0,100,100,2,0,1,0,0,9,60,60,40,1
Style: OutroBadge,Montserrat,22,&H00FFFFFF&,&H00FFFFFF&,&H00000000&,&HA0000000,-1,0,0,0,100,100,2,0,1,2,2,3,100,100,50,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    
    # Teaser badge at start
    events.append(f"Dialogue: 1,0:00:00.00,0:00:15.00,TeaserBadge,,0,0,0,,{{\\fad(250,250)\\pos(100,70)}}{{\\c&H003333FF&}}● {{\\c&H00E0E0E0&}}PREVIEW HIGHLIGHT\\N")
    
    # Guest lower-third at 0:18 - 0:26
    events.append(f"Dialogue: 1,0:00:18.00,0:00:26.00,LowerThirdBar,,0,0,0,,{{\\fad(400,400)\\pos(120,950)}}{{\\c&H0026A7FF&}}❙ {{\\c&H00FFFFFF&}}{guest.upper()}\\N")
    events.append(f"Dialogue: 1,0:00:18.00,0:00:26.00,LowerThirdSub,,0,0,0,,{{\\fad(400,400)\\pos(138,985)}}FIGURING OUT WITH RAJ SHAMANI • MASTERCLASS\\N")
    
    # Subtle Watermark
    dur_str = format_ass_time(duration_sec)
    events.append(f"Dialogue: 2,0:00:00.00,{dur_str},Watermark,,0,0,0,,{{\\an9\\pos(1860,45)}}FIGURING OUT // CLIPS")
    
    # Spoken Dialogue Subtitles
    for cue in cues:
        c_start = format_ass_time(cue["start"])
        c_end = format_ass_time(cue["end"])
        text = cue["text"]
        # Clean text and prevent ASS control char clashes
        clean_text = text.replace("{", "(").replace("}", ")").replace("\\", "/")
        events.append(f"Dialogue: 0,{c_start},{c_end},BroadcastSub,,0,0,0,,{{\\fad(100,100)}}{clean_text}")
        
    # Outro Callout
    outro_start = max(0.0, duration_sec - 12.0)
    outro_s_str = format_ass_time(outro_start)
    events.append(f"Dialogue: 1,{outro_s_str},{dur_str},OutroBadge,,0,0,0,,{{\\fad(400,400)\\an3\\pos(1820,1020)}}{{\\c&H00FFFFFF&}}WATCH FULL PODCAST {{\\c&H0000F0FF&}}↗\\N{{\\fnArial\\fs15\\c&H00A0A0A0&}}Link in description & pinned comment\\N")
    
    return header + "\n".join(events) + "\n"

def generate_srt(cues):
    srt_lines = []
    for idx, cue in enumerate(cues, 1):
        s_time = format_srt_time(cue["start"])
        e_time = format_srt_time(cue["end"])
        srt_lines.append(f"{idx}\n{s_time} --> {e_time}\n{cue['text']}\n")
    return "\n".join(srt_lines)

def process_ayyoub_clips():
    transcript_file = os.path.join(TRANSCRIPTS_DIR, "podcast_transcript.json")
    if not os.path.exists(transcript_file):
        print("Transcript file not found:", transcript_file)
        return
        
    with open(transcript_file, "r", encoding="utf-8") as f:
        tdata = json.load(f)
    segments = tdata.get("segments", [])
    
    # 1. Process 4 Long Clips
    long_clips_file = os.path.join(ANALYSIS_DIR, "long_clips.json")
    if os.path.exists(long_clips_file):
        with open(long_clips_file, "r", encoding="utf-8") as f:
            lc_data = json.load(f)
            
        for clip in lc_data.get("long_clips", []):
            cid = clip["id"]
            c_start = clip["start_sec"]
            c_end = clip["end_sec"]
            dur = clip["duration_sec"]
            guest = "Ayyoub El Osrouti"
            title = clip.get("title_primary", cid)
            
            # Filter segments in range
            clip_words = []
            for seg in segments:
                for w in seg.get("words", []):
                    w_abs_s = w.get("start", 0)
                    w_abs_e = w.get("end", 0)
                    if c_start <= w_abs_s <= c_end:
                        clip_words.append(w)
                        
            cues = split_segment_into_broadcast_cues(clip_words, c_start, c_end)
            
            # Save word-level transcript JSON
            t_json_path = os.path.join(LONG_CLIPS_DIR, f"{cid}_transcript.json")
            with open(t_json_path, "w", encoding="utf-8") as f:
                json.dump({
                    "clip_id": cid,
                    "title": title,
                    "guest": guest,
                    "duration_sec": dur,
                    "total_words": len(clip_words),
                    "total_cues": len(cues),
                    "cues": cues
                }, f, indent=2)
                
            # Save SRT
            srt_path = os.path.join(LONG_CLIPS_DIR, f"{cid}.srt")
            with open(srt_path, "w", encoding="utf-8") as f:
                f.write(generate_srt(cues))
                
            # Save Broadcast ASS with spoken subtitles
            ass_path = os.path.join(LONG_CLIPS_DIR, f"{cid}.ass")
            with open(ass_path, "w", encoding="utf-8") as f:
                f.write(generate_broadcast_ass(cid, title, guest, cues, dur))
                
            print(f"[Long Clip] Processed {cid}: {len(clip_words)} words, {len(cues)} broadcast dialogue cues -> {ass_path}")

    # 2. Process 10 Viral Shorts
    shorts_file = os.path.join(SHORTS_DIR, "manifest_10outof10.json")
    if os.path.exists(shorts_file):
        with open(shorts_file, "r", encoding="utf-8") as f:
            sh_data = json.load(f)
            
        for short in sh_data.get("shorts", []):
            sid = short["id"]
            s_start = short.get("start_sec", short.get("start", 0))
            s_end = short.get("end_sec", short.get("end", 0))
            dur = short.get("duration", s_end - s_start)
            title = short.get("banner", sid)
            
            clip_words = []
            for seg in segments:
                for w in seg.get("words", []):
                    w_abs_s = w.get("start", 0)
                    w_abs_e = w.get("end", 0)
                    if s_start <= w_abs_s <= s_end:
                        clip_words.append(w)
                        
            cues = split_segment_into_broadcast_cues(clip_words, s_start, s_end, max_words=3, max_chars=18)
            
            # Save word-level transcript JSON
            t_json_path = os.path.join(SHORTS_DIR, f"{sid}_transcript.json")
            with open(t_json_path, "w", encoding="utf-8") as f:
                json.dump({
                    "clip_id": sid,
                    "title": title,
                    "duration_sec": dur,
                    "total_words": len(clip_words),
                    "total_cues": len(cues),
                    "cues": cues
                }, f, indent=2)
                
            # Save SRT
            srt_path = os.path.join(SHORTS_DIR, f"{sid}.srt")
            with open(srt_path, "w", encoding="utf-8") as f:
                f.write(generate_srt(cues))
                
            print(f"[Short] Processed {sid}: {len(clip_words)} words, {len(cues)} cues -> {t_json_path}")

def process_robert_greene_clips():
    rg_dir = os.path.join(EPISODES_DIR, "this_behaviour_is_making_you_mentally_we")
    t_file = os.path.join(rg_dir, "transcript.json")
    if not os.path.exists(t_file):
        return
        
    with open(t_file, "r", encoding="utf-8") as f:
        tdata = json.load(f)
    segments = tdata.get("segments", [])
    
    shorts_dir = os.path.join(rg_dir, "shorts")
    os.makedirs(shorts_dir, exist_ok=True)
    manifest_file = os.path.join(shorts_dir, "manifest.json")
    
    if os.path.exists(manifest_file):
        with open(manifest_file, "r", encoding="utf-8") as f:
            sh_data = json.load(f)
            
        for short in sh_data.get("shorts", []):
            sid = short["id"]
            s_start = short.get("start", 0)
            s_end = short.get("end", 35)
            dur = short.get("duration", 35)
            title = short.get("banner", sid)
            
            clip_words = []
            for seg in segments:
                for w in seg.get("words", []):
                    w_abs_s = w.get("start", 0)
                    w_abs_e = w.get("end", 0)
                    if s_start <= w_abs_s <= s_end:
                        clip_words.append(w)
                        
            cues = split_segment_into_broadcast_cues(clip_words, s_start, s_end, max_words=3, max_chars=18)
            
            t_json_path = os.path.join(shorts_dir, f"{sid}_transcript.json")
            with open(t_json_path, "w", encoding="utf-8") as f:
                json.dump({
                    "clip_id": sid,
                    "title": title,
                    "duration_sec": dur,
                    "total_words": len(clip_words),
                    "total_cues": len(cues),
                    "cues": cues
                }, f, indent=2)
                
            srt_path = os.path.join(shorts_dir, f"{sid}.srt")
            with open(srt_path, "w", encoding="utf-8") as f:
                f.write(generate_srt(cues))
                
            print(f"[Robert Greene Short] Processed {sid}: {len(clip_words)} words")

if __name__ == "__main__":
    print("=== Generating Pinnacle Word-Level Transcripts & Broadcast Subtitles ===")
    process_ayyoub_clips()
    process_robert_greene_clips()
    print("=== Pinnacle Transcript Generation Complete ===")
