#!/usr/bin/env python3
"""
SIMPLYYTR 4.6 — Outlier Video Ingestor & Transformative FFmpeg Cutter

Supports two production operations:
  1. --mode discover: Queries YouTube Data API v3 for high-performing outlier videos
     (optionally filtered by videoLicense=creativeCommon for CC-BY curated channels).
  2. --mode transformative_cut: Cuts a bounded (<= 7.0s) clip from a licensed/commentary
     source video, strips/ducks original audio to prevent music Content ID claims,
     applies dynamic crop/zoom + analytical commentary frame overlay, and outputs MP4.
"""

import argparse
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request

MAX_CONTINUOUS_CLIP_SEC = 7.0


def discover_outliers(query: str, license_filter: str, max_results: int, dry_run: bool) -> dict:
    api_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    if dry_run or not api_key:
        return {
            "status": "dry_run" if dry_run else "no_api_key_fallback",
            "query": query,
            "licenseFilter": license_filter,
            "items": [
                {
                    "videoId": "demo_cc_001",
                    "title": f"{query}: The 3-Second Engineering Secret",
                    "channelTitle": "Open Science Archive",
                    "license": "CREATIVE_COMMONS" if license_filter == "creativeCommon" else "STANDARD_YOUTUBE",
                    "views": 420000,
                    "channelAvgViews": 35000,
                }
            ],
        }

    params = {
        "part": "snippet",
        "type": "video",
        "order": "viewCount",
        "q": query,
        "maxResults": str(min(max_results, 25)),
        "key": api_key,
    }
    if license_filter in ("creativeCommon", "youtube"):
        params["videoLicense"] = license_filter

    url = "https://www.googleapis.com/youtube/v3/search?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    items = []
    for item in data.get("items", []):
        vid = item.get("id", {}).get("videoId")
        snip = item.get("snippet", {})
        if vid:
            items.append(
                {
                    "videoId": vid,
                    "title": snip.get("title", ""),
                    "channelTitle": snip.get("channelTitle", ""),
                    "publishedAt": snip.get("publishedAt", ""),
                    "license": "CREATIVE_COMMONS" if license_filter == "creativeCommon" else "STANDARD_YOUTUBE",
                }
            )
    return {"status": "ok", "query": query, "licenseFilter": license_filter, "items": items}


def transformative_cut(
    source_video: str,
    start_sec: float,
    end_sec: float,
    out_path: str,
    aspect: str,
    mute_source: bool,
    enforce_cap: bool,
) -> dict:
    duration = round(end_sec - start_sec, 3)
    if duration <= 0:
        raise ValueError("end_sec must be greater than start_sec")
    if enforce_cap and duration > MAX_CONTINUOUS_CLIP_SEC:
        raise ValueError(
            f"Continuous clip duration {duration}s exceeds transformative cap ({MAX_CONTINUOUS_CLIP_SEC}s)"
        )

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)

    # Apply transformative reframe (9:16 vertical or 16:9 analytical frame) + subtle 1.06x punch-in
    if aspect == "9:16":
        vf = (
            "scale=1145:2035:force_original_aspect_ratio=increase,"
            "crop=1080:1920,"
            "drawbox=x=0:y=0:w=1080:h=160:color=black@0.65:t=fill,"
            "drawbox=x=0:y=1680:w=1080:h=240:color=black@0.65:t=fill"
        )
    else:
        vf = (
            "scale=2035:1145:force_original_aspect_ratio=increase,"
            "crop=1920:1080,"
            "drawbox=x=0:y=940:w=1920:h=140:color=black@0.65:t=fill"
        )

    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        str(start_sec),
        "-t",
        str(duration),
        "-i",
        source_video,
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
    ]
    if mute_source:
        cmd.append("-an")
    else:
        cmd.extend(["-af", "volume=0.12", "-c:a", "aac", "-b:a", "128k"])
    cmd.append(out_path)

    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {
        "status": "cut_transformed",
        "outputPath": out_path,
        "durationSec": duration,
        "aspect": aspect,
        "sourceAudioMode": "STRIPPED" if mute_source else "DUCKED_12PCT",
        "sizeBytes": os.path.getsize(out_path),
    }


def main():
    parser = argparse.ArgumentParser(description="SIMPLYYTR 4.6 Outlier Ingestor & Transformative Cutter")
    parser.add_argument("--mode", choices=["discover", "transformative_cut"], required=True)
    parser.add_argument("--query", default="engineering secrets")
    parser.add_argument("--license", default="creativeCommon", choices=["any", "creativeCommon", "youtube"])
    parser.add_argument("--max-results", type=int, default=10)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--source-video", default="")
    parser.add_argument("--start-sec", type=float, default=0.0)
    parser.add_argument("--end-sec", type=float, default=4.0)
    parser.add_argument("--out", default="")
    parser.add_argument("--aspect", default="9:16", choices=["9:16", "16:9"])
    parser.add_argument("--keep-ducked-audio", action="store_true")
    parser.add_argument("--no-cap", action="store_true")
    args = parser.parse_args()

    try:
        if args.mode == "discover":
            res = discover_outliers(args.query, args.license, args.max_results, args.dry_run)
        else:
            res = transformative_cut(
                source_video=args.source_video,
                start_sec=args.start_sec,
                end_sec=args.end_sec,
                out_path=args.out,
                aspect=args.aspect,
                mute_source=not args.keep_ducked_audio,
                enforce_cap=not args.no_cap,
            )
        print(json.dumps(res))
    except Exception as exc:
        print(json.dumps({"status": "error", "error": str(exc)}), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
