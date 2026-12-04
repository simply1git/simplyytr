r"""
SIMPLYYTR 2.0 — Channel Profile & Autonomous Episode Ingestion Engine
Allows setting specific creator channels/profiles (e.g. Raj Shamani, BeerBiceps, Diary of a CEO),
automatically querying recent episodes via yt-dlp, and triggering dynamic ingestion & repurposing.
"""

import os
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

import sys
import json
import re
import argparse
import subprocess
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
PIPELINE_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline")
PROFILES_PATH = os.path.join(PIPELINE_DIR, "channel_profiles.json")
CATALOG_PATH = os.path.join(PIPELINE_DIR, "episodes_catalog.json")
DOWNLOADS_DIR = os.path.join(PIPELINE_DIR, "downloads")

DEFAULT_SEARCH_DIRS = [
    r"C:\Users\Hp\Downloads\GHOSTdownloder\Video",
    r"C:\Users\Hp\Downloads",
    DOWNLOADS_DIR
]

def load_profiles() -> Dict:
    if os.path.exists(PROFILES_PATH):
        try:
            with open(PROFILES_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"active_channel_id": "rajshamani", "channels": []}

def save_profiles(data: Dict):
    os.makedirs(os.path.dirname(PROFILES_PATH), exist_ok=True)
    with open(PROFILES_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

def _format_views(vc: int) -> str:
    if vc >= 1_000_000:
        return f"{vc / 1_000_000:.1f}M views"
    if vc >= 1_000:
        return f"{round(vc / 1_000)}K views"
    return f"{vc} views" if vc > 0 else "Recent"


def _classify_duration_tier(dur_sec: float) -> str:
    """
    Maps video duration to YouTube algorithm slotting & Suggested Next-Token tiers
    (Beyondnikhil huHFNReVll8 Step 3 Time-Budget Fit & Suggestion Tab matching).
    """
    d = float(dur_sec or 0)
    if d <= 0:
        return "STANDARD"
    if d < 62:
        return "SHORT_LOOP"
    if d < 1200:
        return "TIME_BUDGET_UNDER_20M"
    return "DEEP_DIVE_NEXT_TOKEN"


def _compute_vph_metrics(
    view_count: int,
    published_raw: Any = None,
    duration_sec: float = 0.0,
    now_utc: Optional[datetime] = None,
) -> Dict:
    """
    Computes deterministic Views Per Hour (VPH), publish age, and duration tier
    from real observed YouTube view_count + publishDate/timestamp metadata.
    Never fabricates analytics: returns None VPH / UNKNOWN status if age is unavailable.
    """
    now = now_utc or datetime.now(timezone.utc)
    pub_dt: Optional[datetime] = None
    pub_iso: Optional[str] = None

    if isinstance(published_raw, (int, float)) and published_raw > 1_000_000_000:
        try:
            pub_dt = datetime.fromtimestamp(float(published_raw), tz=timezone.utc)
            pub_iso = pub_dt.isoformat()
        except Exception:
            pub_dt = None
    elif isinstance(published_raw, str) and published_raw.strip():
        raw_s = published_raw.strip()
        try:
            if re.fullmatch(r"\d{8}", raw_s):
                pub_dt = datetime.strptime(raw_s, "%Y%m%d").replace(tzinfo=timezone.utc)
            elif len(raw_s) == 10 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_s):
                pub_dt = datetime.strptime(raw_s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            else:
                norm_s = raw_s[:-1] + "+00:00" if raw_s.endswith("Z") else raw_s
                pub_dt = datetime.fromisoformat(norm_s)
                if pub_dt.tzinfo is None:
                    pub_dt = pub_dt.replace(tzinfo=timezone.utc)
                else:
                    pub_dt = pub_dt.astimezone(timezone.utc)
            pub_iso = pub_dt.isoformat()
        except Exception:
            pub_dt = None

    age_hours: Optional[float] = None
    age_label: Optional[str] = None
    vph: Optional[float] = None
    vph_status = "UNKNOWN"

    if pub_dt is not None:
        age_hours = max(1.0, round((now - pub_dt).total_seconds() / 3600.0, 1))
        if age_hours < 48:
            age_label = f"{max(1, int(round(age_hours)))}h ago"
        elif age_hours < 24 * 60:
            age_label = f"{max(1, int(round(age_hours / 24.0)))}d ago"
        elif age_hours < 24 * 365:
            age_label = f"{max(1, int(round(age_hours / (24.0 * 30.0))))}mo ago"
        else:
            age_label = f"{age_hours / (24.0 * 365.0):.1f}y ago"

        if view_count > 0:
            vph = round(view_count / age_hours, 1)
            if vph >= 50.0:
                vph_status = "ACTIVE_MOMENTUM"
            elif vph >= 10.0:
                vph_status = "STEADY"
            else:
                vph_status = "LOW_OR_STALE"

    return {
        "published_at": pub_iso,
        "age_hours": age_hours,
        "age_label": age_label,
        "vph": vph,
        "vph_status": vph_status,
        "duration_tier": _classify_duration_tier(duration_sec),
    }


def classify_title_archetype(title: str) -> str:
    """Classifies proven YouTube packaging archetypes (learned from @jaketrinder research)."""
    t = (title or "").lower()
    if "the art of" in t:
        return "The Art Of [Mastery]"
    if "new rules" in t or "new era" in t or "changed forever" in t or "changes everything" in t:
        return "Shift / New Rules"
    if "so fast" in t or "feels like cheating" in t or "in 1 day" in t:
        return "Unfair Speed"
    if "if you don't understand" in t or "once you learn" in t or "truth about" in t or "psychology" in t:
        return "Mechanism → Outcome"
    if re.search(r"\b(speedr[ua]n|watch me|i spent|i tested|i built|i made)\b", t) or "how " in t:
        return "Proof / Mechanism Breakdown"
    if "most valuable" in t or "full course" in t or "everything you need" in t or "masterclass" in t or "the only" in t:
        return "Definitive Pillar"
    if ("give me" in t or "only " in t) and "minute" in t:
        return "Timed Mastery"
    return "Direct Topic"


def _compute_median(nums: List[int]) -> float:
    clean = sorted(n for n in nums if n > 0)
    if not clean:
        return 0.0
    mid = len(clean) // 2
    if len(clean) % 2 == 1:
        return float(clean[mid])
    return (clean[mid - 1] + clean[mid]) / 2.0


def fetch_channel_videos(handle_or_url: str, limit: int = 15) -> Tuple[Optional[Dict], List[Dict]]:
    """
    Fetches channel metadata and recent videos/shorts/playlists using yt-dlp with node runtime.
    Calculates channel baseline median & 3.0x Breakout Outlier Multiplier (@jaketrinder DFS method).
    """
    target = handle_or_url.strip()
    if not target.startswith("http"):
        if not target.startswith("@"):
            target = f"@{target}"
        target = f"https://www.youtube.com/{target}/videos"
    else:
        clean_t = target.rstrip("/")
        if "/@" in clean_t and not any(clean_t.endswith(s) for s in ["/videos", "/shorts", "/streams", "/live"]):
            target = f"{clean_t}/videos"

    cmd = [
        "yt-dlp",
        "--js-runtimes", "node",
        "--flat-playlist",
        "--dump-single-json",
        "--playlist-end", str(limit),
        target
    ]

    try:
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=30)
        if res.returncode != 0:
            print(f"[channel_fetcher] Warning: yt-dlp error: {res.stderr[:200]}", file=sys.stderr)
            return None, []
        data = json.loads(res.stdout)
    except Exception as e:
        print(f"[channel_fetcher] Exception fetching channel: {e}", file=sys.stderr)
        return None, []

    inferred_handle = "@" + target.split("@")[-1].split("/")[0] if "@" in target else handle_or_url.strip()
    channel_meta = {
        "channel": data.get("channel") or data.get("uploader") or data.get("title") or inferred_handle,
        "channel_id": data.get("channel_id") or data.get("id"),
        "handle": data.get("uploader_id") or inferred_handle,
        "url": data.get("channel_url") or data.get("webpage_url") or target,
        "followers": f"{round((data.get('channel_follower_count') or 0)/1000000, 1)}M" if data.get("channel_follower_count") else None,
        "avatar_url": None
    }

    # Extract avatar (prefer square image, ignore _custom_ invalid endpoints)
    thumbs = data.get("thumbnails") or []
    for t in thumbs:
        t_url = t.get("url") or ""
        if t_url and ("avatar" in t.get("id", "").lower() or t.get("width") == t.get("height")):
            channel_meta["avatar_url"] = t_url
            break

    entries = data.get("entries") or []
    view_nums = [int(e.get("view_count") or 0) for e in entries if e.get("view_count")]
    median_views = _compute_median(view_nums)
    channel_meta["median_views"] = int(median_views)
    channel_meta["breakout_count"] = 0

    videos = []
    for e in entries:
        vid_id = e.get("id")
        title = e.get("title")
        if not vid_id or not title:
            continue
        dur_sec = e.get("duration") or 0
        h = int(dur_sec // 3600)
        m = int((dur_sec % 3600) // 60)
        s = int(dur_sec % 60)
        dur_str = f"{h}h {m:02d}m" if h > 0 else f"{m}m {s:02d}s"

        vc = int(e.get("view_count") or 0)
        multiplier = round(vc / median_views, 1) if median_views > 0 and vc > 0 else 1.0
        is_breakout = multiplier >= 3.0
        if is_breakout:
            channel_meta["breakout_count"] += 1

        vph_info = _compute_vph_metrics(
            vc,
            e.get("timestamp") or e.get("release_timestamp") or e.get("upload_date"),
            dur_sec,
        )

        # Check if already available locally
        is_local, local_path = find_local_match(title, vid_id)

        # Get best thumbnail (ensure reliable public CDN thumbnail)
        vthumbs = e.get("thumbnails") or []
        raw_thumb = vthumbs[-1].get("url") if vthumbs else ""
        if not raw_thumb or "_custom_" in raw_thumb or "hq720" in raw_thumb:
            thumb_url = f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg"
        else:
            thumb_url = raw_thumb

        videos.append({
            "id": vid_id,
            "title": title,
            "url": f"https://www.youtube.com/watch?v={vid_id}",
            "duration": dur_str,
            "duration_sec": dur_sec,
            "duration_tier": vph_info["duration_tier"],
            "thumbnail": thumb_url,
            "view_count": vc,
            "views": _format_views(vc),
            "vph": vph_info["vph"],
            "vph_status": vph_info["vph_status"],
            "age_label": vph_info["age_label"],
            "published_at": vph_info["published_at"],
            "outlier_multiplier": multiplier,
            "is_breakout": is_breakout,
            "archetype": classify_title_archetype(title),
            "is_local": is_local,
            "local_path": local_path,
            "source_channel_handle": channel_meta["handle"],
            "source_channel_name": channel_meta["channel"]
        })

    return channel_meta, videos


def scout_youtube_niche(seed_query: str, limit: int = 12) -> Dict:
    """
    War Map Niche Scout (learned from @jaketrinder 'Art of Winning' & Depth-First Search):
    Queries live YouTube search results for a territory, computes View Floor (median) & View Ceiling (max),
    identifies >=3x outlier videos and proven packaging archetypes, and recommends a Way In strategy.
    """
    q = (seed_query or "").strip()
    if not q:
        raise ValueError("Seed topic query is required for War Map scouting")

    cmd = [
        "yt-dlp",
        "--js-runtimes", "node",
        "--flat-playlist",
        "--dump-single-json",
        f"ytsearch{max(5, min(20, limit))}:{q}",
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=35)
    if res.returncode != 0:
        raise RuntimeError(f"yt-dlp niche search failed: {res.stderr[:250]}")

    data = json.loads(res.stdout)
    entries = data.get("entries") or []

    # Parallel lightweight HTML metadata fetch for real search view counts & channel names (~1-2s total)
    from concurrent.futures import ThreadPoolExecutor
    import urllib.request

    def _enrich_entry(entry: Dict) -> Dict:
        vid_id = entry.get("id")
        vc = int(entry.get("view_count") or 0)
        ch_name = entry.get("channel") or entry.get("uploader") or ""
        if vid_id and (vc == 0 or not ch_name):
        pub_raw: Any = entry.get("timestamp") or entry.get("release_timestamp") or entry.get("upload_date")
        if vid_id and (vc == 0 or not ch_name or not pub_raw):
            try:
                req = urllib.request.Request(
                    f"https://www.youtube.com/watch?v={vid_id}",
                    headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
                )
                with urllib.request.urlopen(req, timeout=6) as resp:
                    html = resp.read(260000).decode("utf-8", errors="ignore")
                    html = resp.read(280000).decode("utf-8", errors="ignore")
                if vc == 0:
                    m_vc = re.search(r'"viewCount":"(\d+)"', html)
                    if m_vc:
                        vc = int(m_vc.group(1))
                if not ch_name:
                    m_ch = re.search(r'"ownerChannelName":"([^"]+)"', html)
                    if m_ch:
                        ch_name = m_ch.group(1).encode("utf-8").decode("unicode_escape", errors="ignore")
                if not pub_raw:
                    m_pd = re.search(r'"(?:publishDate|uploadDate)":"([^"]+)"', html)
                    if m_pd:
                        pub_raw = m_pd.group(1)
            except Exception:
                pass
        entry["_enriched_vc"] = vc
        entry["_enriched_channel"] = ch_name or "YouTube Creator"
        entry["_enriched_pub"] = pub_raw
        return entry

    with ThreadPoolExecutor(max_workers=8) as pool:
        entries = list(pool.map(_enrich_entry, entries))

    view_nums = [int(e.get("_enriched_vc") or 0) for e in entries if e.get("_enriched_vc")]
    view_floor = int(_compute_median(view_nums))
    view_ceiling = max(view_nums) if view_nums else 0

    candidates = []
    archetype_counts: Dict[str, int] = {}
    tier_counts: Dict[str, int] = {}
    breakout_count = 0
    active_vph_breakouts = 0

    for e in entries:
        vid_id = e.get("id")
        title = e.get("title")
        if not vid_id or not title:
            continue
        dur_sec = e.get("duration") or 0
        h = int(dur_sec // 3600)
        m = int((dur_sec % 3600) // 60)
        s = int(dur_sec % 60)
        dur_str = f"{h}h {m:02d}m" if h > 0 else f"{m}m {s:02d}s"
        vc = int(e.get("_enriched_vc") or 0)
        vph_info = _compute_vph_metrics(vc, e.get("_enriched_pub"), dur_sec)
        multiplier = round(vc / view_floor, 1) if view_floor > 0 and vc > 0 else 1.0
        is_breakout = multiplier >= 3.0
        if is_breakout:
            breakout_count += 1
            if (vph_info["vph"] or 0.0) >= 10.0:
                active_vph_breakouts += 1
        arch = classify_title_archetype(title)
        archetype_counts[arch] = archetype_counts.get(arch, 0) + 1
        tier_counts[vph_info["duration_tier"]] = tier_counts.get(vph_info["duration_tier"], 0) + 1

        candidates.append({
            "id": vid_id,
            "title": title,
            "url": f"https://www.youtube.com/watch?v={vid_id}",
            "duration": dur_str,
            "duration_sec": dur_sec,
            "duration_tier": vph_info["duration_tier"],
            "thumbnail": f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg",
            "view_count": vc,
            "views": _format_views(vc),
            "vph": vph_info["vph"],
            "vph_status": vph_info["vph_status"],
            "age_label": vph_info["age_label"],
            "published_at": vph_info["published_at"],
            "outlier_multiplier": multiplier,
            "is_breakout": is_breakout,
            "archetype": arch,
            "source_channel_name": e.get("_enriched_channel") or "YouTube Creator",
            "source_channel_handle": e.get("uploader_id") or "",
        })

    candidates.sort(key=lambda x: x["view_count"], reverse=True)
    candidates.sort(key=lambda x: ((x.get("vph") or 0.0), x["view_count"]), reverse=True)
    detected_archs = [{"archetype": k, "count": v} for k, v in sorted(archetype_counts.items(), key=lambda kv: -kv[1])]
    recommended_duration_tier = (
        max(tier_counts.items(), key=lambda kv: kv[1])[0] if tier_counts else "TIME_BUDGET_UNDER_20M"
    )

    if len(candidates) <= 6 and view_ceiling >= 25000:
        keyword_supply_gap = "LOW_SUPPLY_KEYWORD_WEDGE"
    elif active_vph_breakouts >= 1:
        keyword_supply_gap = "ACTIVE_OUTLIER_SUGGESTED_GAP"
    elif breakout_count >= 1:
        keyword_supply_gap = "LEGACY_OUTLIER_LOW_VPH"
    else:
        keyword_supply_gap = "COMPETITIVE_TOPIC"

    if view_floor < 15000 and view_ceiling >= 100000:
        way_in = "Underserved Opportunity — high ceiling proves real demand while incumbents average weak views. Win with a Definitive Deep Dive or 'What Changed' breakdown."
    elif breakout_count >= 2:
        way_in = "Proven High-Attention Territory — stack guest/authority demand or bridge a specific mechanism to the desired outcome ('If you don't understand X...')."
        way_in = "Underserved Opportunity — high ceiling proves real demand while incumbents average weak views. Win with a Definitive Deep Dive or 'What Changed' breakdown + spoken keyword clarity for Search."
    elif active_vph_breakouts >= 1:
        way_in = "Active VPH Outlier Gap — breakout videos here have live hourly velocity. Build a strictly similar, higher-satisfaction upgrade to draft underneath them in YouTube's Suggestion Tab."
    elif breakout_count >= 1:
        way_in = "Historical Outliers (Verify VPH) — older breakouts exist with slower current VPH. Differentiate with a fresher angle or narrower entity keyword rather than cloning stale packaging."
    else:
        way_in = "Competitive Territory — stand out via DOAC Contrast Block packaging + zero-fluff 4-P's opening hook and first-principles depth."
        way_in = "Competitive Territory — stand out via DOAC Contrast Block packaging, 4-P's opening hook, and strict Channel History topical focus."

    return {
        "query": q,
        "view_floor": view_floor,
        "view_ceiling": view_ceiling,
        "median_label": _format_views(view_floor),
        "ceiling_label": _format_views(view_ceiling),
        "breakout_count": breakout_count,
        "active_vph_breakouts": active_vph_breakouts,
        "keyword_supply_gap": keyword_supply_gap,
        "recommended_duration_tier": recommended_duration_tier,
        "detected_archetypes": detected_archs,
        "way_in_strategy": way_in,
        "candidates": candidates,
    }

def find_local_match(title: str, video_id: Optional[str] = None) -> Tuple[bool, Optional[str]]:
    """Checks if a video matching keywords or ID exists in local downloads."""
    clean_title = re.sub(r"[^a-zA-Z0-9]+", " ", title.lower()).strip()
    words = [w for w in clean_title.split() if len(w) > 3][:5]

    for sdir in DEFAULT_SEARCH_DIRS:
        if not os.path.exists(sdir):
            continue
        try:
            for fname in os.listdir(sdir):
                if not fname.lower().endswith((".mp4", ".mkv")):
                    continue
                lower_f = fname.lower()
                if video_id and video_id.lower() in lower_f:
                    return True, os.path.join(sdir, fname)
                # Word match score
                matches = sum(1 for w in words if w in lower_f)
                if matches >= 2 or (len(words) == 1 and matches == 1):
                    return True, os.path.join(sdir, fname)
        except Exception:
            pass

    return False, None

def resolve_or_download_video(url_or_path: str, title_hint: Optional[str] = None) -> str:
    """
    Given a local path, YouTube URL, or video ID:
    1. If local path exists, returns it.
    2. If remote, checks downloads/ for an exact video ID match.
    3. Downloads best 720p+ MP4 stream via yt-dlp into downloads/.
    """
    # 1. Local path check
    if os.path.exists(url_or_path):
        return os.path.abspath(url_or_path)

    # 2. Extract video ID or URL
    is_yt = "youtube.com" in url_or_path or "youtu.be" in url_or_path or re.match(r"^[a-zA-Z0-9_-]{11}$", url_or_path)
    if is_yt:
        vid_id = url_or_path if re.match(r"^[a-zA-Z0-9_-]{11}$", url_or_path) else None
        if not vid_id:
            m = re.search(r"(?:v=|\/)([a-zA-Z0-9_-]{11})", url_or_path)
            if m:
                vid_id = m.group(1)

        # Check exact video ID in downloads/ first (never hijack unrelated local files)
        os.makedirs(DOWNLOADS_DIR, exist_ok=True)
        if vid_id:
            for ext in [".mp4", ".mkv", ".webm"]:
                exact_dl = os.path.join(DOWNLOADS_DIR, f"{vid_id}{ext}")
                if os.path.exists(exact_dl) and os.path.getsize(exact_dl) > 100 * 1024:
                    print(f"[channel_fetcher] Found cached download: {exact_dl}")
                    return exact_dl

        # Download via yt-dlp
        out_template = os.path.join(DOWNLOADS_DIR, f"{vid_id or 'podcast_stream'}.%(ext)s")
        yt_url = url_or_path if url_or_path.startswith("http") else f"https://www.youtube.com/watch?v={vid_id}"

        print(f"[channel_fetcher] Downloading video stream from {yt_url}...")
        attempts = [
            [
                "yt-dlp",
                "--remote-components", "ejs:github",
                "--js-runtimes", "node",
                "-f", "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b[height<=720]/18/b",
                "--merge-output-format", "mp4",
                "-o", out_template,
                yt_url
            ],
            [
                "yt-dlp",
                "--extractor-args", "youtube:player_client=android_vr,tv",
                "-f", "b[height<=720][ext=mp4]/18/b",
                "--merge-output-format", "mp4",
                "-o", out_template,
                yt_url
            ],
        ]
        res = None
        for cmd in attempts:
            res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            if res.returncode == 0:
                for ext in [".mp4", ".mkv", ".webm"]:
                    cand = os.path.join(DOWNLOADS_DIR, f"{vid_id or 'podcast_stream'}{ext}")
                    if os.path.exists(cand) and os.path.getsize(cand) > 100 * 1024:
                        return cand
        print(f"[channel_fetcher] yt-dlp download failed: {(res.stderr[-300:] if res and res.stderr else 'unknown')}", file=sys.stderr)

    raise ValueError(f"Could not resolve video file for: {url_or_path}")

def auto_create_from_video(
    video_source: str,
    custom_title: Optional[str] = None,
    guest_name: Optional[str] = None,
    host_name: Optional[str] = None,
    whisper_model: str = "auto",
    language: str = "auto",
):
    """Resolves the video and executes dynamic podcast pipeline."""
    sys.path.insert(0, os.path.join(PIPELINE_DIR, "scripts"))
    import dynamic_podcast_pipeline

    try:
        dynamic_podcast_pipeline.update_status(
            "RESOLVING_STREAM", 5,
            f"Resolving video stream for: {custom_title or video_source}...",
            None, custom_title
        )
        video_path = resolve_or_download_video(video_source, custom_title)
        print(f"[channel_fetcher] Ingesting video: {video_path}")
        ep_data = dynamic_podcast_pipeline.ingest_podcast(
            video_path, custom_title, guest_name, host_name,
            source_hint=video_source,
            whisper_model=whisper_model,
            language=language,
        )
        print(f"[channel_fetcher] Dynamic Ingestion Completed successfully for: {ep_data.get('title')}")
        return ep_data
    except Exception as e:
        print(f"[channel_fetcher] Error during auto_create_from_video: {e}")
        dynamic_podcast_pipeline.update_status(
            "ERROR", 0,
            f"Ingestion failed: {e}",
            None, custom_title,
            error=str(e)
        )
        raise

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SIMPLYYTR Channel Profile & Ingest Engine")
    parser.add_argument("--fetch-channel", type=str, help="Channel handle or URL to fetch recent videos")
    parser.add_argument("--scout", type=str, help="Scout YouTube topic territory via War Map search (returns View Floor/Ceiling & Outliers)")
    parser.add_argument("--limit", type=int, default=15, help="Max results for channel fetch or niche scout")
    parser.add_argument("--auto-create", action="store_true", help="Auto-create clips from video")
    parser.add_argument("--source", type=str, help="Video URL, local path, or video ID")
    parser.add_argument("--title", type=str, help="Optional custom title")
    parser.add_argument("--guest", type=str, help="Optional guest name")
    parser.add_argument("--host", type=str, help="Optional host / creator name")
    parser.add_argument("--whisper-model", type=str, default="auto", help="Whisper model (auto, small, small.en, tiny.en)")
    parser.add_argument("--language", type=str, default="auto", help="Speech language (auto, en, hi)")

    args = parser.parse_args()

    if args.scout:
        result = scout_youtube_niche(args.scout, limit=args.limit)
        print(json.dumps(result, indent=2))

    elif args.fetch_channel:
        meta, vids = fetch_channel_videos(args.fetch_channel, limit=args.limit)
        print(json.dumps({"meta": meta, "videos": vids}, indent=2))

    elif args.auto_create and args.source:
        ep = auto_create_from_video(args.source, args.title, args.guest, args.host, args.whisper_model, args.language)
        print(json.dumps({"status": "success", "episode": ep}, indent=2))
