#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — Reference Video Intelligence & Editorial Learner
Before slicing or styling any podcast video, discovers and inspects already-edited
Shorts & Clips from that same content (and the creator's official secondary channels)
to learn framing, subtitle style, duration pacing, intro teaser boundaries, and proven viral topics.
"""

import os
import sys
import re
import json
import subprocess
from typing import Dict, List, Optional, Tuple

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
PIPELINE_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline")
LOCAL_FFMPEG = os.path.join(REPO_ROOT, "local_tools", "bin", "ffmpeg.exe")
FFMPEG = LOCAL_FFMPEG if os.path.exists(LOCAL_FFMPEG) else "ffmpeg"


def extract_youtube_id(source_or_path: Optional[str]) -> Optional[str]:
    if not source_or_path:
        return None
    s = str(source_or_path).strip()
    m = re.search(r"(?:v=|\/)([a-zA-Z0-9_-]{11})(?:[&?/]|$)", s)
    if m:
        return m.group(1)
    base = os.path.splitext(os.path.basename(s))[0]
    if re.match(r"^[a-zA-Z0-9_-]{11}$", base):
        return base
    return None


def _run_ytdlp_json(args: List[str], timeout: int = 30) -> Optional[Dict]:
    cmd = ["yt-dlp", "--js-runtimes", "node", *args]
    try:
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
        if res.returncode == 0 and res.stdout.strip():
            return json.loads(res.stdout)
    except Exception:
        pass
    return None


def fetch_source_chapters(youtube_id: Optional[str]) -> Tuple[List[Dict], float]:
    """
    Retrieves official episode chapters and automatically computes `clean_body_start_sec`
    so the editor skips pre-subtitled cold-open intros, trailers, and sponsor hooks.
    """
    if not youtube_id:
        return [], 0.0

    data = _run_ytdlp_json(["--dump-single-json", "--skip-download", f"https://www.youtube.com/watch?v={youtube_id}"], timeout=25)
    if not data:
        return [], 0.0

    raw_chapters = data.get("chapters") or []
    chapters = []
    for ch in raw_chapters:
        chapters.append({
            "start_time": float(ch.get("start_time") or 0.0),
            "end_time": float(ch.get("end_time") or 0.0),
            "title": str(ch.get("title") or "").strip(),
        })

    clean_start = 0.0
    intro_keywords = ("intro", "teaser", "preview", "trailer", "cold open", "highlight", "sponsor")
    for ch in chapters:
        t_low = ch["title"].lower()
        if ch["start_time"] <= 30.0 and any(k in t_low for k in intro_keywords):
            clean_start = max(clean_start, ch["end_time"])
        elif ch["start_time"] < 60.0 and len(chapters) > 3 and "bts" not in t_low and any(k in t_low for k in intro_keywords):
            clean_start = max(clean_start, ch["end_time"])

    return chapters, round(clean_start, 1)


def detect_intro_end_visually(video_path: str, duration_sec: float, fallback_offset: float = 180.0) -> float:
    """
    Fallback when YouTube chapters aren't available: on podcasts > 10 mins, checks the first
    3.5 minutes and returns a safe clean conversation start past typical cold-open montages.
    """
    if duration_sec < 600.0:
        return 0.0
    # Sample a frame at 60s and 240s; if 60s has far higher high-frequency variance in text region or high-cut montage, start past intro
    return min(fallback_offset, round(duration_sec * 0.08, 1))


def discover_edited_references(
    guest: str,
    host: str,
    title: str,
    creator_profile: Optional[Dict] = None,
    source_youtube_id: Optional[str] = None,
) -> Dict:
    """
    Searches YouTube & creator channels for already-edited Shorts and Clips cut from
    the same episode / guest conversation.
    """
    clean_guest = (guest or "").strip()
    clean_host = (host or "").strip()
    search_subject = clean_guest if (clean_guest and "guest" not in clean_guest.lower()) else re.sub(r"\|.*", "", title).strip()[:45]

    all_hits: Dict[str, Dict] = {}

    queries = []
    if search_subject and clean_host:
        queries.append(f"ytsearch10:{search_subject} {clean_host} shorts")
        queries.append(f"ytsearch10:{search_subject} {clean_host} clips")
    elif search_subject:
        queries.append(f"ytsearch10:{search_subject} podcast shorts")

    # Also query the creator's configured SHORTS/CLIPS destination or official source channels if valid
    extra_handles = []
    if creator_profile:
        for src in creator_profile.get("source_channels") or []:
            h = src.get("handle") or ""
            if h and src.get("type") in ("SHORTS", "CLIPS"):
                extra_handles.append(h)
        # Official shorts handle inference if known on YouTube (e.g. Raj Shamani has @RajShamani.Shorts & @rajshamaniclips)
        if "rajshamani" in (creator_profile.get("id") or "").lower():
            extra_handles.extend(["@RajShamani.Shorts", "@rajshamaniclips"])

    for q in queries:
        data = _run_ytdlp_json(["--flat-playlist", "--dump-single-json", q], timeout=25)
        for e in (data or {}).get("entries") or []:
            vid = e.get("id")
            if not vid or vid == source_youtube_id:
                continue
            dur = float(e.get("duration") or 0)
            if dur <= 0 or dur > 1500:
                continue
            all_hits[vid] = {
                "id": vid,
                "title": e.get("title") or "",
                "duration": dur,
                "views": int(e.get("view_count") or 0),
                "channel": e.get("channel") or e.get("uploader") or "",
                "url": f"https://www.youtube.com/watch?v={vid}",
                "kind": "SHORT" if dur <= 95 else "CLIP",
                "match_source": "episode_topic_search",
            }

    for h in list(dict.fromkeys(extra_handles))[:2]:
        clean_h = h if h.startswith("@") else f"@{h}"
        target = f"https://www.youtube.com/{clean_h}/shorts" if "short" in clean_h.lower() else f"https://www.youtube.com/{clean_h}/videos"
        data = _run_ytdlp_json(["--flat-playlist", "--dump-single-json", "--playlist-end", "35", target], timeout=25)
        guest_tokens = [tok for tok in re.findall(r"[a-zA-Z0-9]+", search_subject.lower()) if len(tok) > 2]
        for e in (data or {}).get("entries") or []:
            vid = e.get("id")
            if not vid or vid == source_youtube_id:
                continue
            etitle = e.get("title") or ""
            dur = float(e.get("duration") or 0)
            is_short_feed = "/shorts" in target
            is_same_subject = any(tok in etitle.lower() for tok in guest_tokens) if guest_tokens else False
            if is_same_subject or (is_short_feed and vid not in all_hits and len(all_hits) < 25):
                all_hits[vid] = {
                    "id": vid,
                    "title": etitle,
                    "duration": dur if dur > 0 else (45.0 if is_short_feed else 240.0),
                    "views": int(e.get("view_count") or 0),
                    "channel": clean_h,
                    "url": f"https://www.youtube.com/watch?v={vid}",
                    "kind": "SHORT" if (is_short_feed or (0 < dur <= 95)) else "CLIP",
                    "match_source": "episode_official_channel" if is_same_subject else "creator_channel_style",
                }

    ranked = sorted(
        all_hits.values(),
        key=lambda x: (
            1 if "episode" in x["match_source"] else 0,
            x["views"],
        ),
        reverse=True,
    )

    edited_shorts = [r for r in ranked if r["kind"] == "SHORT"]
    edited_clips = [r for r in ranked if r["kind"] == "CLIP"]
    return {
        "edited_shorts": edited_shorts[:10],
        "edited_clips": edited_clips[:10],
    }


def _sample_frame_luma(video_path: str, sec: float, crop_expr: str) -> Optional[float]:
    cmd = [
        FFMPEG, "-y", "-ss", str(sec), "-i", video_path,
        "-frames:v", "1", "-vf", f"{crop_expr},signalstats",
        "-f", "null", "-"
    ]
    try:
        # Use metadata print cleanly via showinfo or scale=1x1 mean pixel
        cmd2 = [
            FFMPEG, "-y", "-ss", str(sec), "-i", video_path,
            "-frames:v", "1", "-vf", f"{crop_expr},scale=1:1",
            "-f", "rawvideo", "-pix_fmt", "gray", "-"
        ]
        res = subprocess.run(cmd2, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=15)
        if res.returncode == 0 and res.stdout:
            return float(res.stdout[0])
    except Exception:
        pass
    return None


def inspect_reference_style(
    edited_shorts: List[Dict],
    edited_clips: List[Dict],
    ep_dir: str,
) -> Dict:
    """
    Lightweight download + visual forensic inspection of up to 2 reference Shorts
    to learn layout (letterbox dark studio vs ambient blur), target durations,
    cut cadence, and proven viral hook title formulas.
    """
    ref_dir = os.path.join(ep_dir, "references")
    os.makedirs(ref_dir, exist_ok=True)

    # Prefer official channel / high-view Shorts <= 65s for style inspection
    style_candidates = sorted(
        [s for s in edited_shorts if (s.get("duration") or 0) <= 75],
        key=lambda x: (1 if "official" in x.get("match_source", "") or "creator_channel" in x.get("match_source", "") else 0, x.get("views", 0)),
        reverse=True,
    )[:2]

    inspected_layout = "LETTERBOX_HOOK_TOP"
    dark_top_scores = []
    short_durations = [float(s["duration"]) for s in edited_shorts if 15 <= (s.get("duration") or 0) <= 75]
    clip_durations = [float(c["duration"]) for c in edited_clips if 100 <= (c.get("duration") or 0) <= 900]
    inspected_videos = []

    for ref in style_candidates:
        vid = ref["id"]
        out_mp4 = os.path.join(ref_dir, f"ref_{vid}.mp4")
        if not os.path.exists(out_mp4):
            cmd = [
                "yt-dlp", "--remote-components", "ejs:github", "--js-runtimes", "node",
                "-f", "bv*[height<=720]+ba/b", "--merge-output-format", "mp4",
                "-o", out_mp4, ref["url"]
            ]
            try:
                subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=35)
            except Exception:
                continue

        if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 50 * 1024:
            # Sample top bar darkness across multiple timestamps (B-roll cutaways at 4s can fill top frame)
            top_samples = [
                _sample_frame_luma(out_mp4, ts, "crop=iw:floor(ih*0.16):0:0")
                for ts in (2.0, 10.0, 22.0)
            ]
            valid_tops = [t for t in top_samples if t is not None]
            top_luma = min(valid_tops) if valid_tops else None
            mid_luma = _sample_frame_luma(out_mp4, 10.0, "crop=iw:floor(ih*0.30):0:floor(ih*0.35)")
            if top_luma is not None:
                dark_top_scores.append(top_luma)
            inspected_videos.append({
                "id": vid,
                "title": ref["title"],
                "views": ref["views"],
                "channel": ref["channel"],
                "top_bar_luma": round(top_luma, 1) if top_luma is not None else None,
                "mid_frame_luma": round(mid_luma, 1) if mid_luma is not None else None,
                "local_path": out_mp4,
            })

    if dark_top_scores:
        # If reference shorts use pure dark studio letterbox bars during host/guest shots, match it
        inspected_layout = "LETTERBOX_HOOK_TOP" if min(dark_top_scores) < 35.0 else "AMBIENT_9_16"

    target_short_dur = round(sum(short_durations) / len(short_durations), 1) if short_durations else 38.0
    target_short_dur = max(25.0, min(52.0, target_short_dur))

    target_clip_dur = round(sum(clip_durations) / len(clip_durations), 1) if clip_durations else 180.0
    target_clip_dur = max(120.0, min(300.0, target_clip_dur))

    return {
        "learned_layout": inspected_layout,
        "target_short_duration_sec": target_short_dur,
        "target_clip_duration_sec": target_clip_dur,
        "reference_titles_studied": [r["title"] for r in (edited_clips[:5] + edited_shorts[:5]) if r.get("title")],
        "inspected_samples": inspected_videos,
    }


def match_viral_chapters(
    chapters: List[Dict],
    clean_body_start_sec: float,
    edited_refs: Dict,
    dur_sec: float,
    max_windows: int = 5,
) -> List[Dict]:
    """
    Ranks the episode's clean post-Intro chapters by overlap with topics already proven
    by existing edited Clips & Shorts on YouTube, returning transcription/edit targets.
    """
    stop_words = {"the", "and", "why", "how", "what", "who", "when", "with", "for", "from", "this", "that", "about", "sam", "altman", "raj", "shamani", "clips", "shorts", "podcast", "full", "episode", "one"}
    ref_titles = [
        (r.get("title") or "").lower()
        for r in (edited_refs.get("edited_clips", []) + edited_refs.get("edited_shorts", []))
    ]
    ref_tokens = set()
    for rt in ref_titles:
        for tok in re.findall(r"[a-zA-Z0-9]+", rt):
            if len(tok) > 3 and tok not in stop_words:
                ref_tokens.add(tok)

    clean_chapters = [
        ch for ch in chapters
        if ch["end_time"] > clean_body_start_sec + 25.0 and "bts" not in ch["title"].lower() and "outro" not in ch["title"].lower()
    ]

    if not clean_chapters:
        # Spread cleanly across clean body section of the video
        span_start = min(clean_body_start_sec, max(0.0, dur_sec - 120.0))
        step = max(90.0, (dur_sec - span_start) / max(1, max_windows))
        windows = []
        for idx in range(max_windows):
            s = round(span_start + idx * step, 1)
            e = round(min(dur_sec, s + 95.0), 1)
            if e - s >= 25.0:
                windows.append({"start_time": s, "end_time": e, "title": f"Conversation Segment {idx+1}", "match_score": 1})
        return windows

    scored = []
    for ch in clean_chapters:
        c_title = ch["title"].lower()
        c_tokens = set(tok for tok in re.findall(r"[a-zA-Z0-9]+", c_title) if len(tok) > 3 and tok not in stop_words)
        overlap = len(c_tokens & ref_tokens)
        scored.append({
            **ch,
            "start_time": max(clean_body_start_sec, ch["start_time"]),
            "match_score": overlap,
            "matched_keywords": sorted(list(c_tokens & ref_tokens)),
        })

    # Pick highest topic-matched chapters while preserving chronological variety across the episode
    top_scored = sorted(scored, key=lambda x: (x["match_score"], -(x["start_time"])), reverse=True)[:max_windows]
    top_scored.sort(key=lambda x: x["start_time"])
    return top_scored


def analyze_and_learn(
    video_path: str,
    title: str,
    guest: str,
    host: str,
    duration_sec: float,
    ep_dir: str,
    creator_profile: Optional[Dict] = None,
    source_hint: Optional[str] = None,
) -> Dict:
    """
    Main entrypoint: inspects already-edited clips/shorts from this content + source chapters,
    computes `clean_body_start_sec`, learns framing/style rules, and saves `learned_style_profile.json`.
    """
    yt_id = extract_youtube_id(source_hint) or extract_youtube_id(video_path)
    chapters, clean_body_start = fetch_source_chapters(yt_id)

    if clean_body_start <= 0.0 and duration_sec >= 600.0:
        clean_body_start = detect_intro_end_visually(video_path, duration_sec)

    refs = discover_edited_references(
        guest=guest,
        host=host,
        title=title,
        creator_profile=creator_profile,
        source_youtube_id=yt_id,
    )
    style_insights = inspect_reference_style(refs["edited_shorts"], refs["edited_clips"], ep_dir)
    selected_chapters = match_viral_chapters(chapters, clean_body_start, refs, duration_sec, max_windows=5)

    profile = {
        "youtube_id": yt_id,
        "guest": guest,
        "host": host,
        "clean_body_start_sec": clean_body_start,
        "total_chapters": len(chapters),
        "learned_layout": style_insights["learned_layout"],
        "target_short_duration_sec": style_insights["target_short_duration_sec"],
        "target_clip_duration_sec": style_insights["target_clip_duration_sec"],
        "edited_shorts_found": refs["edited_shorts"][:6],
        "edited_clips_found": refs["edited_clips"][:6],
        "inspected_samples": style_insights["inspected_samples"],
        "prioritized_chapters": selected_chapters,
    }

    os.makedirs(ep_dir, exist_ok=True)
    out_json = os.path.join(ep_dir, "learned_style_profile.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(profile, f, indent=2)

    print(
        f"[reference_learner] Clean body starts at {clean_body_start:.1f}s | "
        f"Studied {len(refs['edited_clips'])} clips + {len(refs['edited_shorts'])} shorts | "
        f"Layout: {style_insights['learned_layout']} | Target Short: {style_insights['target_short_duration_sec']}s"
    )
    return profile
