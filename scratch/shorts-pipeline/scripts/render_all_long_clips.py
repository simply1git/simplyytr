r"""
SIMPLYYTR 2.0 — Render All Broadcast Long Clips
Renders any missing long clips from long_clips.json using the studio broadcast styling.
"""

import os
import sys
import json
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
from long_clip_renderer import render_long_clip

MANIFEST_PATH = os.path.join(SCRIPT_DIR, "..", "analysis", "long_clips.json")
OUTPUT_DIR = os.path.join(SCRIPT_DIR, "..", "output", "long_clips")
DEFAULT_PODCAST = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')

IMPACT_CUES_MAP = {
    "clip_01_the_623km_journey": [
        {"rel_sec": 28.0, "text": "THE ULTRA MARATHON CHALLENGE"},
        {"rel_sec": 75.0, "text": "ONE LOOP: 6.7 KILOMETERS"},
        {"rel_sec": 145.0, "text": "RUNNING 4 DAYS WITH NO SLEEP"},
        {"rel_sec": 260.0, "text": "93 CONSECUTIVE LOOPS"},
        {"rel_sec": 340.0, "text": "THE FINAL MAN STANDING"}
    ],
    "clip_02_david_goggins_mindset": [
        {"rel_sec": 35.0, "text": "THE 40% BRAIN LIMIT"},
        {"rel_sec": 120.0, "text": "DAVID GOGGINS MINDSET"},
        {"rel_sec": 210.0, "text": "THE MIND GIVES UP FIRST"},
        {"rel_sec": 320.0, "text": "UNBREAKABLE DISCIPLINE"}
    ],
    "clip_03_the_science_of_pain": [
        {"rel_sec": 40.0, "text": "PAIN IS JUST A SIGNAL"},
        {"rel_sec": 130.0, "text": "THE BRAIN CAN MUTE PAIN"},
        {"rel_sec": 250.0, "text": "SUFFERING IS A CHOICE"},
        {"rel_sec": 360.0, "text": "OVERCOMING PHYSICAL BREAKDOWN"}
    ],
    "clip_04_worst_advice_for_youth": [
        {"rel_sec": 30.0, "text": "THE OVERNIGHT SUCCESS LIE"},
        {"rel_sec": 100.0, "text": "WHY YOUR 20S MATTER"},
        {"rel_sec": 180.0, "text": "BRUTAL REALITY OF AMBITION"},
        {"rel_sec": 260.0, "text": "STOP CHASING SHORTCUTS"}
    ]
}

def main():
    if not os.path.exists(MANIFEST_PATH):
        print(f"Error: Manifest not found at {MANIFEST_PATH}")
        sys.exit(1)

    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    long_clips = data.get("long_clips", [])
    print(f"Found {len(long_clips)} long clips in manifest.")
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    for clip in long_clips:
        cid = clip["id"]
        out_file = os.path.join(OUTPUT_DIR, f"{cid}.mp4")
        if os.path.exists(out_file) and os.path.getsize(out_file) > 10 * 1024 * 1024:
            size_mb = os.path.getsize(out_file) / (1024 * 1024)
            print(f"[SKIP] {cid}.mp4 already exists ({size_mb:.2f} MB)")
            continue

        co = clip.get("cold_open_hook", {})
        cues = IMPACT_CUES_MAP.get(cid, None)

        print(f"\n[RENDER] Starting broadcast render for: {cid}")
        render_long_clip(
            podcast_path=DEFAULT_PODCAST,
            start_sec=clip["start_sec"],
            end_sec=clip["end_sec"],
            topic_title=clip["lower_third_banner"],
            output_path=out_file,
            guest_name="Ayyoub El Osrouti",
            guest_role="Ultra-Endurance Athlete & World Record Runner",
            cold_open_start=co.get("start_sec"),
            cold_open_end=co.get("end_sec"),
            impact_cues=cues
        )

    print("\n✓ All broadcast long clips processed successfully!")

if __name__ == "__main__":
    main()
