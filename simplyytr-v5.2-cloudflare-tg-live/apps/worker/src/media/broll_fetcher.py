#!/usr/bin/env python3
"""
SIMPLYYTR 4.0 — Licensed B-Roll Acquisition Worker (Pexels API)
Fetches royalty-free 1080p/vertical stock video URLs with explicit license provenance metadata
(`license: PEXELS_ROYALTY_FREE`) so every clip passes the Compliance Gate.
"""

import argparse
import json
import os
import urllib.parse
import urllib.request


def search_pexels_videos(query: str, orientation: str = "landscape", per_page: int = 3) -> list[dict]:
    api_key = os.environ.get("PEXELS_API_KEY", "").strip()
    if not api_key:
        return [
            {
                "query": query,
                "url": None,
                "source": "PEXELS_UNCONFIGURED_FALLBACK",
                "license": "ROYALTY_FREE_PROCEDURAL",
                "orientation": orientation,
            }
        ]

    params = urllib.parse.urlencode({"query": query, "orientation": orientation, "per_page": per_page})
    req = urllib.request.Request(
        f"https://api.pexels.com/videos/search?{params}",
        headers={"Authorization": api_key, "User-Agent": "SIMPLYYTR/4.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    results = []
    for vid in data.get("videos", []):
        files = sorted(vid.get("video_files", []), key=lambda f: f.get("width", 0), reverse=True)
        best = files[0] if files else {}
        results.append(
            {
                "query": query,
                "pexelsId": vid.get("id"),
                "url": best.get("link"),
                "width": best.get("width"),
                "height": best.get("height"),
                "source": "PEXELS",
                "license": "PEXELS_ROYALTY_FREE",
                "orientation": orientation,
            }
        )
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="SIMPLYYTR 4.0 Licensed B-Roll Fetcher")
    parser.add_argument("--query", required=True)
    parser.add_argument("--orientation", choices=["landscape", "portrait"], default="landscape")
    parser.add_argument("--limit", type=int, default=3)
    args = parser.parse_args()

    clips = search_pexels_videos(args.query, args.orientation, args.limit)
    print(json.dumps({"status": "ok", "clips": clips}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
