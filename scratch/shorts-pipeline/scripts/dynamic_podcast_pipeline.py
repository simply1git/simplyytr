r"""
SIMPLYYTR 2.0 — Dynamic Multi-Podcast Ingestion & Repurposing Engine
Enables the platform to dynamically ingest, transcribe, curate, and repurpose
ANY podcast video on demand, managing an interconnected multi-episode catalog.
"""

import os
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

import sys
import json
import re
import time
import subprocess
from typing import List, Dict, Optional, Tuple

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
PIPELINE_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline")
CATALOG_PATH = os.path.join(PIPELINE_DIR, "episodes_catalog.json")
PROFILES_PATH = os.path.join(PIPELINE_DIR, "channel_profiles.json")
LOCAL_FFMPEG = os.path.join(REPO_ROOT, "local_tools", "bin", "ffmpeg.exe")
FFMPEG = LOCAL_FFMPEG if os.path.exists(LOCAL_FFMPEG) else "ffmpeg"

SCRIPTS_DIR = os.path.join(PIPELINE_DIR, "scripts")
LONG_FORM_DIR = os.path.join(REPO_ROOT, "local_tools", "long_form")
YOUTUBE_PKG_DIR = os.path.join(REPO_ROOT, "local_tools", "youtube")
for _p in (SCRIPTS_DIR, LONG_FORM_DIR, YOUTUBE_PKG_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

USER_HOME = os.path.expanduser("~")
DEFAULT_SEARCH_DIRS = [
    os.path.join(USER_HOME, "Downloads", "GHOSTdownloder", "Video"),
    os.path.join(USER_HOME, "Downloads")
]

def scan_for_discovered_videos() -> List[Dict]:
    """Scans user directories for prospective podcast video files."""
    discovered = []
    seen_paths = set()

    for sdir in DEFAULT_SEARCH_DIRS:
        if not os.path.exists(sdir):
            continue
        try:
            for fname in os.listdir(sdir):
                if not fname.lower().endswith((".mp4", ".mkv", ".mov")):
                    continue
                fpath = os.path.join(sdir, fname)
                if fpath in seen_paths:
                    continue
                seen_paths.add(fpath)

                try:
                    fsize = os.path.getsize(fpath)
                    # Filter out tiny test files < 1MB
                    if fsize < 1024 * 1024:
                        continue
                    
                    # Heuristic: likely a podcast or clip if filename has keywords or > 30MB
                    lower_name = fname.lower()
                    is_podcast_candidate = any(k in lower_name for k in ["podcast", "raj shamani", "shamani", "greene", "limits", "mind", "fo5", "clips"]) or fsize > 30 * 1024 * 1024

                    discovered.append({
                        "filename": fname,
                        "path": fpath,
                        "size_mb": round(fsize / (1024 * 1024), 2),
                        "is_podcast_candidate": is_podcast_candidate
                    })
                except Exception:
                    pass
        except Exception:
            pass

    return discovered

def get_video_duration(video_path: str) -> float:
    """Uses FFmpeg/FFprobe to get duration in seconds."""
    cmd = [FFMPEG, "-i", video_path]
    res = subprocess.run(cmd, stderr=subprocess.PIPE, stdout=subprocess.DEVNULL, text=True)
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", res.stderr)
    if match:
        h, m, s = match.groups()
        return int(h) * 3600 + int(m) * 60 + float(s)
    return 0.0

def format_duration(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    if h > 0:
        return f"{h}h {m:02d}m {s:02d}s"
    return f"{m}m {s:02d}s"

STATUS_PATH = os.path.join(PIPELINE_DIR, "ingestion_status.json")

def update_status(stage: str, progress: int, message: str, ep_id: Optional[str] = None, title: Optional[str] = None, completed: bool = False, error: Optional[str] = None):
    try:
        data = {
            "active": not completed and not bool(error),
            "stage": stage,
            "progress": progress,
            "message": message,
            "episode_id": ep_id,
            "title": title,
            "error": error,
            "timestamp": time.time()
        }
        with open(STATUS_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print(f"[update_status] Warning: {e}")

def load_or_init_catalog() -> Dict:
    """Loads existing catalog or returns a clean empty catalog."""
    if os.path.exists(CATALOG_PATH):
        try:
            with open(CATALOG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict) and isinstance(data.get("episodes"), list):
                    return data
        except Exception:
            pass

    catalog = {"active_episode_id": None, "episodes": []}
    save_catalog(catalog)
    return catalog

def save_catalog(catalog: Dict):
    os.makedirs(os.path.dirname(CATALOG_PATH), exist_ok=True)
    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2)

def load_active_creator_profile(host_override: Optional[str] = None) -> Dict:
    """Loads the matching or currently active creator profile from channel_profiles.json."""
    profiles = {}
    if os.path.exists(PROFILES_PATH):
        try:
            with open(PROFILES_PATH, "r", encoding="utf-8") as f:
                profiles = json.load(f)
        except Exception:
            profiles = {}

    channels = profiles.get("channels") or []
    active_id = profiles.get("active_channel_id")
    matched = None

    if host_override:
        ov_low = host_override.strip().lower()
        for ch in channels:
            if ov_low in (
                (ch.get("id") or "").lower(),
                (ch.get("name") or "").lower(),
                (ch.get("host_name") or "").lower(),
                (ch.get("handle") or "").lower(),
            ):
                matched = ch
                break

    if not matched and active_id:
        matched = next((ch for ch in channels if ch.get("id") == active_id), None)
    if not matched and channels:
        matched = channels[0]

    matched = matched or {}
    host_name = host_override or matched.get("host_name") or matched.get("name") or "Creator"
    show_title = matched.get("show_title") or matched.get("name") or host_name
    raw_handle = matched.get("handle") or "@creator"
    host_handle = raw_handle if raw_handle.startswith("@") else f"@{raw_handle}"
    shorts_ch = matched.get("shorts_channel") or {}
    clips_ch = matched.get("clips_channel") or {}

    return {
        "channel_id": matched.get("id") or "custom",
        "host_name": host_name,
        "host_handle": host_handle,
        "show_title": show_title,
        "style_preset": (matched.get("style_preset") or shorts_ch.get("preset") or "SHAMANI_STUDIO_PRO").upper(),
        "shorts_dest": shorts_ch.get("handle") or host_handle,
        "clips_dest": clips_ch.get("handle") or host_handle,
        "clips_watermark": clips_ch.get("watermark") or f"{show_title.upper()} // CLIPS",
        "raw_profile": matched,
    }

def format_srt_timestamp(sec: float) -> str:
    sec = max(0.0, float(sec))
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    ms = min(999, int(round((sec - int(sec)) * 1000)))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def write_transcript_and_srt(segments: List[Dict], start_t: float, end_t: float, clip_id: str, out_dir: str):
    short_words = []
    for s in segments:
        if s["end"] >= start_t - 0.5 and s["start"] <= end_t + 0.5:
            for w in s.get("words", []):
                if w["start"] >= start_t and w["end"] <= end_t:
                    token = (w.get("text") or w.get("word") or "").strip()
                    short_words.append({
                        **w,
                        "word": w.get("word") or token,
                        "text": token,
                        "start": round(max(0.0, float(w["start"]) - start_t), 2),
                        "end": round(max(0.0, float(w["end"]) - start_t), 2),
                        "abs_start": w["start"],
                        "abs_end": w["end"],
                    })

    t_json_path = os.path.join(out_dir, f"{clip_id}_transcript.json")
    with open(t_json_path, "w", encoding="utf-8") as f:
        json.dump({"clipId": clip_id, "cues": short_words, "total_words": len(short_words)}, f, indent=2)

    srt_lines = []
    for s_idx, sw in enumerate(short_words):
        s_rel = max(0.0, float(sw["start"]))
        e_rel = max(s_rel + 0.25, float(sw["end"]))
        srt_lines.append(
            f"{s_idx+1}\n{format_srt_timestamp(s_rel)} --> {format_srt_timestamp(e_rel)}\n{sw['text'].upper()}\n"
        )
    srt_path = os.path.join(out_dir, f"{clip_id}.srt")
    with open(srt_path, "w", encoding="utf-8") as f:
        f.write("\n".join(srt_lines))
    return short_words

def _clean_hook_headline(chapter_title: Optional[str], win_text: str, guest: str) -> str:
    """Builds a punchy complete studio hook headline matching @RajShamani.Shorts style."""
    src_text = (chapter_title or "").replace("\u2019", "'").replace("\u2018", "'")
    if src_text and "conversation segment" not in src_text.lower():
        clean_ch = re.sub(rf"\b{re.escape(guest)}\b", "", src_text, flags=re.IGNORECASE).strip()
        clean_ch = re.sub(r"^(on|about|the)\s+", "", clean_ch, flags=re.IGNORECASE).strip(" :|-")
        clean_ch = re.sub(r"\babout\s+the\s+future\b", "FOR THE FUTURE", clean_ch, flags=re.IGNORECASE)
        words_ch = [re.sub(r"[^\w\'\?\!\-]", "", w) for w in clean_ch.split() if w.strip()]
        words_ch = [w for w in words_ch if w]
        # Keep up to 8 words; trim any dangling trailing stopword
        words_ch = words_ch[:8]
        while len(words_ch) > 3 and words_ch[-1].lower() in {"the", "and", "about", "of", "for", "to", "in", "a", "an"}:
            words_ch.pop()
        if len(words_ch) >= 3:
            return " ".join(words_ch).upper()

    norm_win = win_text.replace("\u2019", "'").replace("\u2018", "'")
    raw_words = [re.sub(r"[^\w\'\?\!\-]", "", w).strip() for w in norm_win.split() if w.strip()]
    raw_words = [w for w in raw_words if w][:6]
    while len(raw_words) > 3 and raw_words[-1].lower() in {"the", "and", "of", "to", "in", "a"}:
        raw_words.pop()
    if len(raw_words) >= 3:
        return " ".join(raw_words).upper()
    return f"{guest.upper()} KEY INSIGHT"

def _score_hook_opening(text: str) -> float:
    """
    Time-To-Value & 4-P's Hook Opener Scorer (learned from @jaketrinder).
    Rewards strong opening claims, contrasts, numbers, and questions; penalizes trailing filler starts.
    """
    t = (text or "").strip().lower()
    if not t:
        return -10.0
    score = 0.0
    if "?" in t[:90]:
        score += 3.0
    if re.search(r"\b(\d+|percent|million|billion|rule|secret|truth|mistake|never|always|why|how|nobody|everyone)\b", t[:120]):
        score += 2.5
    if re.match(r"^(i|the|you|why|how|most|never|if|this|when|what)\b", t):
        score += 1.5
    if re.match(r"^(and|um|uh|so yeah|like|well|actually,|because)\b", t):
        score -= 2.5
    return score


def _compute_clip_packaging_score(
    text: str,
    dur_sec: float,
    has_chapter_title: bool = False,
    is_short: bool = True,
) -> Dict:
    """
    Deterministic pre-publish transcript & duration readiness rubric combining
    Jake Trinder's 4-P's Time-To-Value hook and Beyondnikhil's Expected Watch Time
    per Impression / Pool clarity / Satisfaction cues (0-97, never fabricated YT telemetry).
    """
    raw = (text or "").strip()
    low = raw.lower()
    hook_raw = _score_hook_opening(raw)
    hook_pts = min(25, max(16, int(round(19.0 + hook_raw))))

    emotion_hits = len(re.findall(r"\b(never|always|truth|secret|mistake|worst|broke|fear|nobody|everything|stop|why)\b", low))
    if "?" in raw or "!" in raw:
        emotion_hits += 1
    emotion_pts = min(25, 16 + emotion_hits * 2)

    words = [w for w in raw.split() if w]
    quotable_pts = min(25, 17 + (3 if has_chapter_title else 0) + (2 if 25 <= len(words) <= 135 else 1) + (2 if re.search(r"\b(you|your|we|most people)\b", low) else 0))

    d = float(dur_sec or 0.0)
    if is_short:
        dur_bonus = 24 if 24.0 <= d <= 45.0 else (21 if 15.0 <= d < 60.0 else 18)
    else:
        dur_bonus = 24 if 90.0 <= d <= 1140.0 else 20
    if raw.endswith((".", "!", "?")):
        dur_bonus = min(25, dur_bonus + 1)

    total = min(97, max(68, hook_pts + emotion_pts + quotable_pts + dur_bonus))
    return {
        "score": total,
        "hook": hook_pts,
        "emotion": emotion_pts,
        "quotability": quotable_pts,
        "loop": dur_bonus,
    }


def select_viral_short_windows(
    segments: List[Dict],
    dur_sec: float,
    max_shorts: int = 5,
    min_start_sec: float = 0.0,
    target_dur_sec: float = 36.0,
) -> List[Dict]:
    """
    Selects distinct non-overlapping high-retention story arcs strictly AFTER `min_start_sec`
    (never over cold-open pre-subtitled intros), diversified across chapters.
    Minimizes Time-To-Value by preferring strong hook segment starts.
    """
    clean_segs = [s for s in segments if float(s["start"]) >= min_start_sec - 0.2]
    if not clean_segs:
        clean_segs = segments

    if not clean_segs:
        safe_s = min(min_start_sec, max(0.0, dur_sec - 15.0))
        if dur_sec - safe_s >= 8.0:
            return [{"start": round(safe_s, 1), "end": round(min(dur_sec, safe_s + target_dur_sec), 1), "text": "Key podcast highlight and core takeaway", "chapter_title": None}]
        return []

    max_len = max(24.0, min(48.0, float(target_dur_sec or 36.0)))
    min_len = min(22.0, max_len * 0.6)

    # First group segments by chapter_title so we spread Shorts across distinct chapters
    by_chapter: Dict[str, List[Dict]] = {}
    for seg in clean_segs:
        ck = seg.get("chapter_title") or "__default__"
        by_chapter.setdefault(ck, []).append(seg)

    def _find_best_hook_idx(seg_list: List[Dict], start_idx: int, lookahead: int = 3) -> int:
        best_i = start_idx
        best_score = -999.0
        for cand_i in range(start_idx, min(len(seg_list), start_idx + lookahead)):
            if float(seg_list[cand_i]["end"]) - float(seg_list[start_idx]["start"]) > 15.0 and cand_i > start_idx:
                break
            sc = _score_hook_opening(seg_list[cand_i].get("text", ""))
            if sc > best_score:
                best_score = sc
                best_i = cand_i
        return best_i

    def _build_window(seg_list: List[Dict], idx_start: int) -> Optional[Tuple[Dict, int]]:
        idx_start = _find_best_hook_idx(seg_list, idx_start)
        w_start = float(seg_list[idx_start]["start"])
        j = idx_start
        while j + 1 < len(seg_list):
            next_end = float(seg_list[j + 1]["end"])
            # Stop within same contiguous chunk (gap < 15s) and within target length
            if float(seg_list[j + 1]["start"]) - float(seg_list[j]["end"]) > 12.0:
                break
            if next_end - w_start <= max_len:
                j += 1
            else:
                break

        w_end = min(dur_sec, float(seg_list[j]["end"]))
        if w_end - w_start < min_len and j + 1 < len(seg_list):
            if float(seg_list[j + 1]["start"]) - float(seg_list[j]["end"]) <= 12.0:
                j += 1
                w_end = min(dur_sec, max(w_start + min_len, float(seg_list[j]["end"])))

        if w_end - w_start < 12.0:
            w_end = min(dur_sec, w_start + 28.0)

        w_text = " ".join(s["text"] for s in seg_list[idx_start : j + 1] if s.get("text")).strip()
        if w_end - w_start < 8.0 or not w_text:
            return None
        return (
            {
                "start": round(w_start, 1),
                "end": round(w_end, 1),
                "text": w_text,
                "chapter_title": seg_list[idx_start].get("chapter_title"),
            },
            j + 1,
        )

    windows: List[Dict] = []
    # Pass 1: 1 flagship clip from the start/core of each distinct chapter
    chapter_cursors: Dict[str, int] = {}
    for ck, seg_list in by_chapter.items():
        if len(windows) >= max_shorts:
            break
        built = _build_window(seg_list, 0)
        if built:
            win, next_idx = built
            windows.append(win)
            chapter_cursors[ck] = next_idx

    # Pass 2: pick additional distinct non-overlapping arcs (min gap 8s) until max_shorts
    while len(windows) < max_shorts:
        added_any = False
        for ck, seg_list in by_chapter.items():
            if len(windows) >= max_shorts:
                break
            cur = chapter_cursors.get(ck, 0)
            last_in_ch = [w["end"] for w in windows if w.get("chapter_title") == seg_list[0].get("chapter_title")]
            min_s = (last_in_ch[-1] + 6.0) if last_in_ch else 0.0
            while cur < len(seg_list) and float(seg_list[cur]["start"]) < min_s:
                cur += 1
            if cur >= len(seg_list):
                continue
            built = _build_window(seg_list, cur)
            if built:
                win, next_idx = built
                windows.append(win)
                chapter_cursors[ck] = next_idx
                added_any = True
        if not added_any:
            break

    windows.sort(key=lambda w: w["start"])
    return windows[:max_shorts]

def _resolve_whisper_model(requested: str = "auto", language: str = "auto") -> Tuple[str, str]:
    """
    Resolves best available faster-whisper model with strict offline cache verification.
    Prefers multilingual 'small' when cached (supports Hindi/Hinglish/English), falls back to 'small.en' then 'tiny.en'.
    """
    hub_dir = os.path.join(os.path.expanduser("~"), ".cache", "huggingface", "hub")

    def _find_cached_snapshot(repo_folder: str) -> Optional[str]:
        snaps_dir = os.path.join(hub_dir, repo_folder, "snapshots")
        if not os.path.isdir(snaps_dir):
            return None
        for snap in os.listdir(snaps_dir):
            cand = os.path.join(snaps_dir, snap)
            m_bin = os.path.join(cand, "model.bin")
            if os.path.isfile(m_bin) and os.path.getsize(m_bin) > 50 * 1024 * 1024:
                return cand
        return None

    req = (requested or "auto").strip().lower()
    lang = (language or "auto").strip().lower()
    needs_multilingual = lang not in ("", "en", "english")

    candidates = []
    if req in ("auto", "small"):
        candidates = ["small", "small.en", "tiny.en"] if not needs_multilingual or req == "auto" else ["small", "small.en", "tiny.en"]
    elif req == "small.en":
        candidates = ["small.en", "small", "tiny.en"]
    elif req == "tiny.en":
        candidates = ["tiny.en", "small.en", "small"]
    else:
        candidates = [req, "small", "small.en", "tiny.en"]

    repo_map = {
        "small": "models--Systran--faster-whisper-small",
        "small.en": "models--Systran--faster-whisper-small.en",
        "tiny.en": "models--Systran--faster-whisper-tiny.en",
    }

    for name in candidates:
        repo = repo_map.get(name)
        if repo:
            snap = _find_cached_snapshot(repo)
            if snap:
                return snap, name

    fallback = "small" if req in ("auto", "small") else req
    return fallback, fallback


def ingest_podcast(
    video_path: str,
    custom_title: Optional[str] = None,
    guest_name: Optional[str] = None,
    host_name: Optional[str] = None,
    source_hint: Optional[str] = None,
    whisper_model: str = "auto",
    language: str = "auto",
    auto_broll: bool = False,
) -> Dict:
    """
    Ingests and processes ANY podcast video:
    1. Discovers & learns from already-edited Shorts/Clips of that content + skips cold-open intros
    2. Extracts audio & transcribes clean post-Intro chapters via faster-whisper
    3. Renders single-track stylized 9:16 Shorts + 16:9 Broadcast Masterclasses + YouTube growth packs
    4. Registers in episodes_catalog.json
    """
    if not os.path.exists(video_path):
        raise FileNotFoundError(f"Video file not found at: {video_path}")

    catalog = load_or_init_catalog()
    profile = load_active_creator_profile(host_name)
    active_host = profile["host_name"]
    host_handle = profile["host_handle"]
    show_title = profile["show_title"]
    style_preset = profile["style_preset"]
    fname = os.path.basename(video_path)
    dur_sec = get_video_duration(video_path)
    dur_str = format_duration(dur_sec)

    # Auto-infer title and guest if not given
    title = custom_title or os.path.splitext(fname)[0].replace("_", " ").replace("｜", "|").strip()
    guest = guest_name
    if not guest:
        if "Mariana" in title or "Zeller" in title:
            guest = "Mariana Van Zeller"
        elif "Daniel Amen" in title or "Amen" in title:
            guest = "Dr. Daniel Amen"
        elif "Vinh Giang" in title:
            guest = "Vinh Giang"
        elif "Sachin" in title:
            guest = "Sachin"
        elif "Robert Greene" in title or "Greene" in title:
            guest = "Robert Greene"
        elif "Ayyoub" in title:
            guest = "Ayyoub El Osrouti"
        elif "|" in title:
            parts = [p.strip() for p in title.split("|")]
            cand_guest = parts[1] if len(parts) >= 2 else parts[0]
            if re.search(r"\bFO\d+\b", cand_guest, re.IGNORECASE) or active_host.lower() in cand_guest.lower():
                m_on = re.match(r"^([A-Z][a-zA-Z.\-]+(?:\s+[A-Z][a-zA-Z.\-]+){1,2})\s+On\b", parts[0])
                guest = m_on.group(1) if m_on else (parts[2].strip() if len(parts) >= 3 else "Featured Guest")
            else:
                guest = cand_guest
        else:
            guest = "Featured Guest"

    # Create slug id
    slug_id = re.sub(r"[^a-zA-Z0-9]+", "_", title.lower())[:40].strip("_")

    # Dedicated episode directory
    ep_dir = os.path.join(PIPELINE_DIR, "episodes", slug_id)
    os.makedirs(ep_dir, exist_ok=True)
    os.makedirs(os.path.join(ep_dir, "long_clips"), exist_ok=True)
    os.makedirs(os.path.join(ep_dir, "shorts"), exist_ok=True)

    wav_path = os.path.join(ep_dir, "audio_16k.wav")
    transcript_path = os.path.join(ep_dir, "transcript.json")
    long_clips_path = os.path.join(ep_dir, "long_clips.json")
    shorts_manifest_path = os.path.join(ep_dir, "shorts_manifest.json")
    matrix_path = os.path.join(ep_dir, "publishing_matrix.json")

    update_status("STUDYING_REFERENCES", 10, f"Studying already-edited clips & chapters for {guest}...", slug_id, title)
    print(f"\n========================================================")
    print(f"DYNAMIC INGESTION: '{title}'")
    print(f"Duration: {dur_str} ({dur_sec:.1f}s) | Guest: {guest}")
    print(f"Episode Dir: {ep_dir}")
    print(f"========================================================")

    learned_profile = {}
    try:
        from reference_learner import analyze_and_learn
        learned_profile = analyze_and_learn(
            video_path=video_path,
            title=title,
            guest=guest,
            host=active_host,
            duration_sec=dur_sec,
            ep_dir=ep_dir,
            creator_profile=profile.get("raw_profile"),
            source_hint=source_hint,
        )
    except Exception as exc:
        print(f"-> Reference learner fallback (continuing cleanly): {exc}")
        learned_profile = {
            "clean_body_start_sec": 180.0 if dur_sec > 600.0 else 0.0,
            "learned_layout": "LETTERBOX_HOOK_TOP" if style_preset == "SHAMANI_STUDIO_PRO" else "AMBIENT_9_16",
            "target_short_duration_sec": 36.0,
            "target_clip_duration_sec": 160.0,
            "prioritized_chapters": [],
            "edited_shorts_found": [],
            "edited_clips_found": [],
        }

    clean_body_start = float(learned_profile.get("clean_body_start_sec") or 0.0)
    if clean_body_start >= dur_sec - 30.0:
        clean_body_start = 0.0
    learned_layout = learned_profile.get("learned_layout") or ("LETTERBOX_HOOK_TOP" if style_preset == "SHAMANI_STUDIO_PRO" else "AMBIENT_9_16")
    target_short_dur = float(learned_profile.get("target_short_duration_sec") or 36.0)
    prioritized_chapters = learned_profile.get("prioritized_chapters") or []

    # Step 1: Extract 16kHz audio if needed
    update_status("EXTRACTING_AUDIO", 20, "Extracting audio stream from video...", slug_id, title)
    if not os.path.exists(wav_path):
        print(f"-> Extracting audio to {os.path.basename(wav_path)}...")
        cmd_wav = [
            FFMPEG, "-y", "-i", video_path,
            "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1",
            wav_path
        ]
        subprocess.run(cmd_wav, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

    # Step 2: Targeted Clean-Body Transcription via faster-whisper
    total_words = 0
    segments = []
    if not os.path.exists(transcript_path):
        update_status("TRANSCRIBING", 35, f"Transcribing clean segments (skipping pre-edited intro < {int(clean_body_start)}s)...", slug_id, title)
        print(f"-> Transcribing clean post-Intro speech with faster-whisper (start >= {clean_body_start:.1f}s)...")
        VENV_SITE = os.path.join(REPO_ROOT, "scratch", "test_kokoro_venv", "Lib", "site-packages")
        if VENV_SITE not in sys.path:
            sys.path.insert(0, VENV_SITE)
        from faster_whisper import WhisperModel
        import numpy as np
        import wave

        model_target, resolved_model_name = _resolve_whisper_model(whisper_model, language)
        req_lang = (language or "auto").strip().lower()
        whisper_lang = None if req_lang in ("", "auto") else req_lang
        if resolved_model_name.endswith(".en"):
            whisper_lang = "en"
        initial_prompt = (
            f"Podcast interview with {guest}, hosted by {active_host} on {show_title}. "
            f"Episode title: {title}."
        )
        _threads = min(6, max(2, (os.cpu_count() or 4) // 2))
        print(f"-> Loading Whisper engine '{resolved_model_name}' (lang={whisper_lang or 'auto'}, threads={_threads})...")
        model = WhisperModel(model_target, device="cpu", compute_type="int8", cpu_threads=_threads, num_workers=1)

        # Build transcription windows strictly >= clean_body_start (matched chapters first!)
        transcribe_windows = []
        if prioritized_chapters:
            for ch in prioritized_chapters[:4]:
                ws = max(clean_body_start, float(ch["start_time"]))
                we = min(dur_sec, ws + 95.0, float(ch["end_time"]))
                if we - ws >= 20.0:
                    transcribe_windows.append({"start": ws, "end": we, "chapter_title": ch.get("title")})
        if not transcribe_windows:
            for c_idx in range(3):
                ws = clean_body_start + c_idx * 120.0
                if ws >= dur_sec - 10.0:
                    break
                we = min(dur_sec, ws + 120.0)
                transcribe_windows.append({"start": ws, "end": we, "chapter_title": None})

        detected_lang = whisper_lang or "auto"
        with wave.open(wav_path, 'rb') as wf:
            sr = wf.getframerate()
            total_frames = wf.getnframes()
            for tw in transcribe_windows:
                ws = tw["start"]
                we = tw["end"]
                start_frame = min(total_frames, int(ws * sr))
                num_frames = min(total_frames - start_frame, int((we - ws) * sr))
                if num_frames <= sr * 3:
                    continue
                wf.setpos(start_frame)
                raw_chunk = wf.readframes(num_frames)
                if not raw_chunk:
                    continue
                chunk_np = np.frombuffer(raw_chunk, dtype=np.int16).astype(np.float32) / 32768.0
                seg_gen, info = model.transcribe(
                    chunk_np,
                    beam_size=1,
                    word_timestamps=True,
                    language=whisper_lang,
                    initial_prompt=initial_prompt,
                    vad_filter=True,
                )
                if info and getattr(info, "language", None):
                    detected_lang = info.language
                for s in seg_gen:
                    w_list = [
                        {
                            "word": w.word,
                            "start": round(ws + w.start, 2),
                            "end": round(ws + w.end, 2),
                            "probability": round(w.probability, 2)
                        }
                        for w in (s.words or [])
                    ]
                    total_words += len(w_list)
                    segments.append({
                        "start": round(ws + s.start, 2),
                        "end": round(ws + s.end, 2),
                        "text": s.text.strip(),
                        "chapter_title": tw.get("chapter_title"),
                        "words": w_list
                    })

        with open(transcript_path, "w", encoding="utf-8") as f:
            json.dump({
                "title": title,
                "whisper_model": resolved_model_name,
                "detected_language": detected_lang,
                "clean_body_start_sec": clean_body_start,
                "duration_seconds": dur_sec,
                "total_words": total_words,
                "total_segments": len(segments),
                "segments": segments
            }, f, indent=2)
        print(f"✓ Transcribed {total_words} words ({resolved_model_name}, lang={detected_lang}) across {len(segments)} segments.")
    else:
        with open(transcript_path, "r", encoding="utf-8") as f:
            tdata = json.load(f)
            total_words = tdata.get("total_words", 0)
            segments = tdata.get("segments", [])
            resolved_model_name = tdata.get("whisper_model", "cached")
            detected_lang = tdata.get("detected_language", "auto")
        print(f"-> Using existing transcript ({total_words} words).")

    # Step 3: Generate Reference-Matched Stylized 9:16 Shorts (Single Crisp Subtitle Layer)
    update_status("SYNTHESIZING_CLIPS", 55, f"Rendering {learned_layout} 9:16 Shorts ({style_preset}) from clean chapters...", slug_id, title)
    print(f"-> Curating reference-matched viral moments (Preset: {style_preset}, Layout: {learned_layout})...")

    try:
        from re_render_golden_shorts import render_short
    except ImportError:
        render_short = None
    try:
        from youtube_packaging_suite import generate_youtube_package
    except ImportError:
        generate_youtube_package = None
    try:
        from long_form_masterclass_engine import render_masterclass
    except ImportError:
        render_masterclass = None

    shorts_dir = os.path.join(ep_dir, "shorts")
    long_dir = os.path.join(ep_dir, "long_clips")
    short_windows = select_viral_short_windows(
        segments,
        dur_sec,
        max_shorts=5,
        min_start_sec=clean_body_start,
        target_dur_sec=target_short_dur,
    )
    shorts_list = []

    for i, win in enumerate(short_windows):
        start_t = win["start"]
        end_t = win["end"]
        dur = end_t - start_t
        short_id = f"short_{i+1:03d}_{slug_id[:12]}"
        banner = _clean_hook_headline(win.get("chapter_title"), win["text"], guest)

        out_mp4 = os.path.join(shorts_dir, f"{short_id}.mp4")
        thumb_path = os.path.join(shorts_dir, f"{short_id}_thumb.jpg")
        pkg_path = os.path.join(shorts_dir, f"{short_id}.youtube_package.json")

        clip_spec = {
            "id": short_id,
            "start": start_t,
            "end": end_t,
            "banner": banner,
            "title": win["text"][:80]
        }

        if not os.path.exists(out_mp4) and os.path.exists(video_path):
            rendered_ok = False
            if render_short is not None:
                try:
                    rendered_ok = render_short(
                        clip_spec,
                        segments,
                        preset=style_preset,
                        video_source=video_path,
                        out_dir=shorts_dir,
                        layout=learned_layout,
                        dynamic_zoom=True,
                    )
                except Exception as exc:
                    print(f"  [!] Stylized short render failed for {short_id}, falling back: {exc}")
                    rendered_ok = False

            if not rendered_ok:
                try:
                    cmd_cut = [
                        FFMPEG, "-y", "-ss", str(start_t), "-t", str(dur), "-i", video_path,
                        "-vf", "crop=min(iw\\,floor(ih*1080/900/2)*2):ih:(iw-min(iw\\,floor(ih*1080/900/2)*2))/2:0,scale=1080:900:flags=lanczos,pad=1080:1920:0:560:black",
                        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22",
                        "-c:a", "aac", "-b:a", "192k", out_mp4
                    ]
                    subprocess.run(cmd_cut, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
                except Exception:
                    pass

        write_transcript_and_srt(segments, start_t, end_t, short_id, shorts_dir)

        broll_ok = False
        broll_script = os.path.join(REPO_ROOT, "local_tools", "broll", "broll_splicer.py")
        st_json_path = os.path.join(shorts_dir, f"{short_id}_transcript.json")
        if auto_broll and i < 2 and os.path.exists(out_mp4) and os.path.exists(broll_script):
            broll_tmp = os.path.join(shorts_dir, f"{short_id}_broll_tmp.mp4")
            try:
                bcmd = [
                    sys.executable,
                    broll_script,
                    "--input-video", out_mp4,
                    "--output-video", broll_tmp,
                    "--framing-mode", learned_layout,
                ]
                if os.path.exists(st_json_path):
                    bcmd.extend(["--transcript-path", st_json_path])
                bres = subprocess.run(bcmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=45)
                if bres.returncode == 0 and os.path.exists(broll_tmp) and os.path.getsize(broll_tmp) > 100 * 1024:
                    os.replace(broll_tmp, out_mp4)
                    broll_ok = True
                elif os.path.exists(broll_tmp):
                    os.remove(broll_tmp)
            except Exception as exc:
                print(f"  [!] Optional auto B-roll skipped for {short_id}: {exc}")

        if not os.path.exists(thumb_path) and os.path.exists(out_mp4):
            try:
                cmd_th = [
                    FFMPEG, "-y", "-ss", str(min(2.5, dur * 0.4)), "-i", out_mp4,
                    "-vframes", "1", "-q:v", "2", thumb_path
                ]
                subprocess.run(cmd_th, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
            except Exception:
                pass

        if generate_youtube_package is not None and not os.path.exists(pkg_path):
            try:
                pkg = generate_youtube_package(
                    title=win.get("chapter_title") or win["text"][:70],
                    guest_name=guest,
                    guest_role=f"Featured Guest on {show_title}",
                    topic=win.get("chapter_title") or win["text"][:80],
                    duration_sec=dur,
                    is_short=True,
                    host_name=active_host,
                    host_handle=host_handle,
                    show_name=show_title,
                    destination_channel=profile["shorts_dest"]
                )
                with open(pkg_path, "w", encoding="utf-8") as pf:
                    json.dump(pkg, pf, indent=2)
            except Exception as exc:
                print(f"  [!] Warning generating short package for {short_id}: {exc}")

        size_mb = round(os.path.getsize(out_mp4) / (1024 * 1024), 2) if os.path.exists(out_mp4) else 0.0
        vrs_info = _compute_clip_packaging_score(win["text"], dur, bool(win.get("chapter_title")), is_short=True)
        shorts_list.append({
            "id": short_id,
            "success": os.path.exists(out_mp4),
            "banner": banner,
            "title": win.get("chapter_title") or win["text"][:75],
            "chapter_topic": win.get("chapter_title"),
            "rendered_preset": style_preset,
            "learned_layout": learned_layout,
            "dynamic_zoom_enabled": True,
            "broll_applied": broll_ok,
            "start": round(start_t, 1),
            "end": round(end_t, 1),
            "duration": round(dur, 1),
            "size_mb": size_mb,
            "vrs_score": vrs_info["score"],
            "vrs_breakdown": vrs_info,
            "video_path": out_mp4,
            "thumb_path": thumb_path
        })

    with open(shorts_manifest_path, "w", encoding="utf-8") as f:
        json.dump({"shorts": shorts_list}, f, indent=2)

    # Step 4: Generate Broadcast 16:9 Long Masterclasses (strictly post-Intro clean chapters)
    update_status("SYNTHESIZING_CLIPS", 80, f"Rendering clean 16:9 masterclasses ({profile['clips_dest']})...", slug_id, title)
    print("-> Rendering clean post-Intro 16:9 broadcast masterclasses...")
    long_list = []
    if dur_sec - clean_body_start >= 40.0:
        segment_specs = []
        if prioritized_chapters:
            for ch in prioritized_chapters[:2]:
                ls = max(clean_body_start, float(ch["start_time"]))
                le = min(dur_sec, ls + 150.0, float(ch["end_time"]))
                if le - ls >= 35.0:
                    segment_specs.append((round(ls, 1), round(le, 1), ch.get("title")))
        if not segment_specs:
            base_s = clean_body_start
            if dur_sec - base_s < 300.0:
                segment_specs.append((round(base_s, 1), round(min(dur_sec, base_s + 160.0), 1), None))
            else:
                segment_specs.append((round(base_s, 1), round(base_s + 150.0, 1), None))
                segment_specs.append((round(base_s + 150.0, 1), round(min(dur_sec, base_s + 310.0), 1), None))

        for j, (l_start, l_end, ch_title) in enumerate(segment_specs):
            l_dur = round(l_end - l_start, 1)
            if l_dur < 30.0:
                continue
            l_id = f"clip_{j+1:02d}_{slug_id[:12]}"
            l_mp4 = os.path.join(long_dir, f"{l_id}.mp4")
            co_start = round(l_start + l_dur * 0.45, 1) if l_dur >= 75.0 else None
            co_end = round(min(l_end, co_start + 12.0), 1) if co_start is not None else None

            topic_label = ch_title or f"{guest}: Masterclass Part {j+1}"
            if not ch_title:
                for s in segments:
                    if s["start"] >= l_start and s["text"]:
                        s_words = [w for w in s["text"].split() if w]
                        if len(s_words) >= 4:
                            topic_label = " ".join(s_words[:7]).strip(" ,.!?")
                            break

            rendered_long_ok = False
            if not os.path.exists(l_mp4) and os.path.exists(video_path) and render_masterclass is not None:
                try:
                    render_masterclass(
                        podcast_path=video_path,
                        start_sec=l_start,
                        end_sec=l_end,
                        topic_title=topic_label[:72],
                        output_path=l_mp4,
                        guest_name=guest,
                        guest_role=f"Conversation on {show_title}",
                        watermark_text=profile["clips_watermark"],
                        cold_open_start=co_start,
                        cold_open_end=co_end,
                        host_name=active_host,
                        host_handle=host_handle,
                        show_name=show_title,
                        generate_package=True
                    )
                    rendered_long_ok = os.path.exists(l_mp4)
                except Exception as exc:
                    print(f"  [!] Masterclass render error for {l_id}: {exc}")

            if not rendered_long_ok and not os.path.exists(l_mp4) and os.path.exists(video_path):
                try:
                    cmd_l = [
                        FFMPEG, "-y", "-ss", str(l_start), "-t", str(min(90.0, l_dur)), "-i", video_path,
                        "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                        "-c:a", "aac", "-b:a", "192k", l_mp4
                    ]
                    subprocess.run(cmd_l, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
                except Exception:
                    pass

            write_transcript_and_srt(segments, l_start, l_end, l_id, long_dir)

            total_long_dur = round(l_dur + ((co_end - co_start) if (co_start is not None and co_end is not None) else 0.0), 1)
            long_vrs = _compute_clip_packaging_score(topic_label, total_long_dur, bool(ch_title), is_short=False)
            long_list.append({
                "id": l_id,
                "title_primary": f"{topic_label} | {guest} on {show_title}",
                "title_conversational": f"The Untold Truth With {guest} | {active_host}",
                "title_curiosity": f"Why Nobody Talks About This ({guest})",
                "topic": topic_label,
                "start_sec": l_start,
                "end_sec": l_end,
                "cold_open_hook": {"start_sec": co_start, "end_sec": co_end} if co_start is not None else None,
                "lower_third_banner": f"{guest.upper()} MASTERCLASS",
                "theme": "Deep-Dive Breakdown & Strategy",
                "vrs_score": long_vrs["score"],
                "vrs_breakdown": long_vrs,
                "duration_sec": total_long_dur,
                "duration_formatted": format_duration(total_long_dur),
                "start_timestamp": f"{int(l_start//60)}:{int(l_start%60):02d}",
                "end_timestamp": f"{int(l_end//60)}:{int(l_end%60):02d}"
            })

    with open(long_clips_path, "w", encoding="utf-8") as f:
        json.dump({"long_clips": long_list}, f, indent=2)

    # Step 5: Publishing Matrix
    chapters = []
    for k, cl in enumerate(long_list):
        chapters.append({"timestamp": cl["start_timestamp"], "title": cl["topic"]})
    matrix_data = {
        "full_podcast": {"title": title, "duration_formatted": dur_str, "chapters": chapters},
        "creator_profile": {k: v for k, v in profile.items() if k != "raw_profile"},
        "learned_style": learned_profile,
        "engine_telemetry": {
            "whisper_model": locals().get("resolved_model_name", whisper_model),
            "detected_language": locals().get("detected_lang", language),
            "dynamic_zoom_enabled": True,
            "auto_broll_enabled": bool(auto_broll),
        },
        "long_clips_fleet": long_list,
        "viral_shorts_fleet": shorts_list
    }
    with open(matrix_path, "w", encoding="utf-8") as f:
        json.dump(matrix_data, f, indent=2)

    # Step 6: Register in Catalog
    update_status("REGISTERING_CATALOG", 92, "Registering dual-stream assets in catalog...", slug_id, title)
    ep_thumb = f"/api/pipeline/podcast/media?type=short&file={shorts_list[0]['id']}_thumb.jpg&episodeId={slug_id}" if shorts_list else None

    ep_entry = {
        "id": slug_id,
        "title": title,
        "guest": guest,
        "host": active_host,
        "channel_id": profile["channel_id"],
        "video_path": video_path,
        "duration_formatted": dur_str,
        "duration_seconds": dur_sec,
        "clean_body_start_sec": clean_body_start,
        "learned_layout": learned_layout,
        "whisper_model": locals().get("resolved_model_name", whisper_model),
        "detected_language": locals().get("detected_lang", language),
        "dynamic_zoom_enabled": True,
        "total_words": total_words,
        "status": "COMPLETED",
        "thumbnail_url": ep_thumb,
        "long_clips_count": len(long_list),
        "viral_shorts_count": len(shorts_list),
        "directories": {
            "long_clips_manifest": long_clips_path,
            "shorts_manifest": shorts_manifest_path,
            "matrix_manifest": matrix_path,
            "transcript_path": transcript_path,
            "long_clips_output": long_dir,
            "shorts_output": shorts_dir
        }
    }

    # Update or append
    existing_idx = next((idx for idx, e in enumerate(catalog.get("episodes", [])) if e["id"] == slug_id), None)
    if existing_idx is not None:
        catalog["episodes"][existing_idx] = ep_entry
    else:
        catalog.setdefault("episodes", []).append(ep_entry)

    catalog["active_episode_id"] = slug_id
    save_catalog(catalog)

    update_status("COMPLETED", 100, f"Created {len(shorts_list)} reference-matched 9:16 Shorts and {len(long_list)} 16:9 Masterclasses!", slug_id, title, completed=True)
    print(f"\n✓ Successfully ingested and activated episode: '{slug_id}' ({len(shorts_list)} Shorts, {len(long_list)} Long Clips)!")
    return ep_entry

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Dynamic Podcast Ingestion Engine")
    parser.add_argument("--video", type=str, help="Path to video file")
    parser.add_argument("--title", type=str, default=None, help="Custom title")
    parser.add_argument("--guest", type=str, default=None, help="Guest name")
    parser.add_argument("--host", type=str, default=None, help="Host / Creator name")
    parser.add_argument("--source", type=str, default=None, help="Optional source URL or YouTube ID")
    parser.add_argument("--whisper-model", type=str, default="auto", help="Whisper model (auto, small, small.en, tiny.en)")
    parser.add_argument("--language", type=str, default="auto", help="Spoken language (auto, en, hi)")
    parser.add_argument("--auto-broll", action="store_true", help="Enable automatic contextual B-roll cutaways during ingestion")
    parser.add_argument("--scan", action="store_true", help="Scan for discovered videos")
    args = parser.parse_args()

    if args.scan:
        vids = scan_for_discovered_videos()
        print(f"Found {len(vids)} discovered videos:")
        for v in vids:
            print(f" - [{v['size_mb']} MB] {v['filename']} (Candidate: {v['is_podcast_candidate']})")
    elif args.video:
        ingest_podcast(
            args.video,
            args.title,
            args.guest,
            args.host,
            source_hint=args.source,
            whisper_model=args.whisper_model,
            language=args.language,
            auto_broll=args.auto_broll,
        )
    else:
        cat = load_or_init_catalog()
        print(f"Catalog has {len(cat.get('episodes', []))} episodes. Active: {cat.get('active_episode_id')}")
