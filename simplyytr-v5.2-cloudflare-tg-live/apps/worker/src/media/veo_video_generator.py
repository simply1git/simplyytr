#!/usr/bin/env python3
"""
SIMPLYYTR 4.5 — Google Veo 3 Motion Video Shot Generator
Generates real 4-6s 9:16 or 16:9 motion video clips for Hero/Hook/Climax shots via the
Gemini / Veo Video Generation API (`VIDEO_GEN_MODEL`, default `veo-3.0-generate-001`),
eliminating the "static AI slideshow" look on Top 1% channels.
"""

import argparse
import json
import os
import time
import urllib.request
from pathlib import Path


def generate_veo_clip(prompt: str, aspect_ratio: str, out_path: Path, dry_run: bool = False) -> dict:
    model = os.environ.get("VIDEO_GEN_MODEL", "veo-3.0-generate-001").strip()
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()

    request_payload = {
        "instances": [{"prompt": prompt}],
        "parameters": {
            "aspectRatio": aspect_ratio,
            "personGeneration": "allow_adult",
        },
    }

    if dry_run or not api_key:
        return {
            "status": "dry_run" if dry_run else "api_key_missing",
            "model": model,
            "aspectRatio": aspect_ratio,
            "outputPath": str(out_path),
            "payload": request_payload,
        }

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:predictLongRunning?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(request_payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        op = json.loads(resp.read().decode("utf-8"))

    op_name = op.get("name")
    if not op_name:
        raise RuntimeError(f"Veo API did not return operation name: {op}")

    # Poll long-running operation until video URI is ready
    poll_url = f"https://generativelanguage.googleapis.com/v1beta/{op_name}?key={api_key}"
    for _ in range(60):
        time.sleep(5)
        with urllib.request.urlopen(poll_url, timeout=30) as presp:
            status = json.loads(presp.read().decode("utf-8"))
        if status.get("done"):
            samples = (
                status.get("response", {})
                .get("generateVideoResponse", {})
                .get("generatedSamples", [])
            )
            if not samples:
                raise RuntimeError(f"Veo operation completed with no video samples: {status}")
            video_uri = samples[0]["video"]["uri"]
            out_path.parent.mkdir(parents=True, exist_ok=True)
            dl_req = urllib.request.Request(f"{video_uri}&key={api_key}")
            with urllib.request.urlopen(dl_req, timeout=60) as vresp:
                out_path.write_bytes(vresp.read())
            return {"status": "generated", "model": model, "outputPath": str(out_path)}

    raise TimeoutError("Veo video generation timed out after 300s")


def main() -> int:
    parser = argparse.ArgumentParser(description="SIMPLYYTR 4.5 Veo 3 Hero Shot Generator")
    parser.add_argument("--prompt", required=True)
    parser.add_argument("--aspect-ratio", choices=["9:16", "16:9"], default="9:16")
    parser.add_argument("--out", required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    res = generate_veo_clip(args.prompt, args.aspect_ratio, Path(args.out), dry_run=args.dry_run)
    print(json.dumps(res))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
