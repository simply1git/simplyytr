r"""
SIMPLYYTR Shorts Platform CLI — Agent-Native Command Line Interface
Inspired by HKUDS/CLI-Anything for structured, programmatic video intelligence and production.

Commands:
  python scripts/simplyytr_shorts_cli.py status
  python scripts/simplyytr_shorts_cli.py list
  python scripts/simplyytr_shorts_cli.py export-capcut [--clip ID | --all]
  python scripts/simplyytr_shorts_cli.py render-mp4 [--clip ID | --all]
  python scripts/simplyytr_shorts_cli.py open-capcut
"""
import sys
import os
import json
import argparse
import subprocess

CAPCUT_EXE = r"C:\Users\Hp\AppData\Local\CapCut\Apps\9.5.0.4050\CapCut.exe"
CAPCUT_DRAFT_ROOT = r"C:\Users\Hp\AppData\Local\CapCut\User Data\Projects\com.lveditor.draft"
TRANSCRIPT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"
MANIFEST_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output_10outof10\manifest_10outof10.json"
OUTPUT_10OUTOF10 = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output_10outof10"

def cmd_status(args):
    print("=== SIMPLYYTR 2.0 VIRAL SHORTS PLATFORM STATUS ===")
    print(f"CapCut Desktop Installed: {os.path.exists(CAPCUT_EXE)}")
    print(f"CapCut Executable: {CAPCUT_EXE}")
    print(f"CapCut Drafts Root: {CAPCUT_DRAFT_ROOT}")
    
    # Check registered drafts
    root_meta = os.path.join(CAPCUT_DRAFT_ROOT, "root_meta_info.json")
    if os.path.exists(root_meta):
        with open(root_meta, "r", encoding="utf-8") as f:
            meta = json.load(f)
        simplyytr_drafts = [d for d in meta.get("all_draft_store", []) if "SIMPLYYTR" in d.get("draft_name", "")]
        print(f"CapCut Drafts Registered: {len(meta.get('all_draft_store', []))} total ({len(simplyytr_drafts)} SIMPLYYTR shorts)")
        
    # Check rendered MP4s
    mp4s = [f for f in os.listdir(OUTPUT_10OUTOF10) if f.endswith(".mp4")] if os.path.exists(OUTPUT_10OUTOF10) else []
    print(f"10/10 Master MP4s Available: {len(mp4s)} videos in {OUTPUT_10OUTOF10}")
    
    # Check transcript
    if os.path.exists(TRANSCRIPT_PATH):
        with open(TRANSCRIPT_PATH, "r", encoding="utf-8") as f:
            t = json.load(f)
        print(f"Podcast Transcript: {t.get('total_words')} words across {t.get('total_segments')} segments ({t.get('duration_seconds')/60:.1f} min)")

def cmd_list(args):
    print("=== CURATED 10/10 VIRAL SHORTS CATALOG ===")
    if not os.path.exists(MANIFEST_PATH):
        print(f"Manifest not found at {MANIFEST_PATH}")
        return
        
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
        
    for s in data.get("shorts", []):
        m, sec = int(s["start"] // 60), int(s["start"] % 60)
        print(f"[{s['id']}] @ {m}:{sec:02d} ({s['duration']:.1f}s) — {s['banner']}")
        print(f"  Title: {s['title']}")
        print(f"  Video: {s['video_path']}")
        print()

def cmd_export_capcut(args):
    from capcut_bridge import create_capcut_draft, export_all_to_capcut
    if args.all or not args.clip:
        export_all_to_capcut()
    else:
        # Load clip from manifest
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        match = [s for s in data.get("shorts", []) if s["id"] == args.clip]
        if not match:
            print(f"Clip '{args.clip}' not found!")
            return
        create_capcut_draft(match[0])

def cmd_open_capcut(args):
    print("Launching CapCut Desktop...")
    if os.path.exists(CAPCUT_EXE):
        subprocess.Popen([CAPCUT_EXE])
        print("✓ CapCut Desktop opened. Navigate to 'Projects' to view your generated shorts.")
    else:
        print(f"CapCut executable not found at {CAPCUT_EXE}")

def cmd_shamani_render(args):
    # Import from the official skill script
    skill_renderer = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".agent", "skills", "shamani-squad-shorts", "scripts"))
    if skill_renderer not in sys.path:
        sys.path.insert(0, skill_renderer)
    from shamani_renderer import render_shamani_short, parse_time_sec

    start_sec = parse_time_sec(args.start)
    end_sec = parse_time_sec(args.end)
    render_shamani_short(
        video_path=args.video,
        start_sec=start_sec,
        end_sec=end_sec,
        banner_text=args.banner,
        output_path=args.output
    )

def cmd_auto_fleet(args):
    from pinnacle_fleet_engine import run_auto_fleet
    manifest = args.manifest or MANIFEST_PATH
    out_dir = args.output_dir or os.path.join(os.path.dirname(OUTPUT_10OUTOF10), "pinnacle_fleet")
    run_auto_fleet(manifest_path=manifest, output_dir=out_dir, limit=args.limit)

def cmd_long_detect(args):
    from detect_long_clips import analyze_and_export_long_clips
    res = analyze_and_export_long_clips()
    print("\n=== HIGH-RETENTION LONG TOPIC CLIPS (16:9) ===")
    for c in res["long_clips"]:
        print(f"[{c['id']}] @ {c['start_timestamp']} -> {c['end_timestamp']} ({c['duration_formatted']})")
        print(f"  Title: {c['title_primary']}")
        print(f"  Topic: {c['topic']}")
        print(f"  Cold Open: {c['cold_open_hook']['start_sec']}s - {c['cold_open_hook']['end_sec']}s")
        print()

def cmd_long_render(args):
    from long_clip_renderer import render_long_clip, DEFAULT_PODCAST
    from detect_long_clips import CURATED_TOPIC_BOUNDARIES
    
    if args.clip:
        match = [c for c in CURATED_TOPIC_BOUNDARIES if c["id"] == args.clip]
        if not match:
            print(f"Clip '{args.clip}' not found!")
            return
        c = match[0]
        out_path = args.output or os.path.join(os.path.dirname(OUTPUT_10OUTOF10), "long_clips", f"{c['id']}.mp4")
        render_long_clip(
            podcast_path=args.podcast or DEFAULT_PODCAST,
            start_sec=c["start_sec"],
            end_sec=c["end_sec"],
            topic_title=c["lower_third_banner"],
            output_path=out_path,
            guest_name=args.guest or "Ayyoub El Osrouti",
            cold_open_start=c["cold_open_hook"]["start_sec"],
            cold_open_end=c["cold_open_hook"]["end_sec"]
        )
    else:
        if not (args.start and args.end and args.title and args.output):
            print("Must specify --clip <ID> OR (--start, --end, --title, --output)")
            return
        render_long_clip(
            podcast_path=args.podcast or DEFAULT_PODCAST,
            start_sec=float(args.start),
            end_sec=float(args.end),
            topic_title=args.title,
            output_path=args.output,
            guest_name=args.guest or "Ayyoub El Osrouti",
            cold_open_start=float(args.co_start) if args.co_start else None,
            cold_open_end=float(args.co_end) if args.co_end else None
        )

def main():
    parser = argparse.ArgumentParser(description="SIMPLYYTR Shorts Platform CLI")
    subparsers = parser.add_subparsers(dest="command")
    
    # status
    subparsers.add_parser("status", help="Show platform and draft status")
    
    # list
    subparsers.add_parser("list", help="List all curated viral clips")
    
    # export-capcut
    p_capcut = subparsers.add_parser("export-capcut", help="Export to CapCut Desktop drafts")
    p_capcut.add_argument("--clip", type=str, help="Clip ID to export")
    p_capcut.add_argument("--all", action="store_true", default=True, help="Export all clips")
    
    # open-capcut
    subparsers.add_parser("open-capcut", help="Open CapCut Desktop")

    # shamani-render
    p_shamani = subparsers.add_parser("shamani-render", help="Render video using Shamani Squad formula")
    p_shamani.add_argument("--video", type=str, required=True, help="Input podcast video path")
    p_shamani.add_argument("--start", type=str, required=True, help="Clip start timestamp (sec or mm:ss)")
    p_shamani.add_argument("--end", type=str, required=True, help="Clip end timestamp (sec or mm:ss)")
    p_shamani.add_argument("--banner", type=str, required=True, help="Hook banner text")
    p_shamani.add_argument("--output", type=str, required=True, help="Output MP4 file path")

    # auto-fleet
    p_fleet = subparsers.add_parser("auto-fleet", help="Run batch pinnacle fleet production")
    p_fleet.add_argument("--limit", type=int, default=3, help="Number of viral shorts to produce")
    p_fleet.add_argument("--manifest", type=str, default=None, help="Manifest JSON path")
    p_fleet.add_argument("--output-dir", type=str, default=None, help="Target output directory")

    # long-detect
    subparsers.add_parser("long-detect", help="Detect high-retention long topic chapters (16:9)")

    # long-render
    p_lrender = subparsers.add_parser("long-render", help="Render standalone horizontal long clip (16:9)")
    p_lrender.add_argument("--clip", type=str, help="Curated Clip ID (e.g. clip_01_the_623km_journey)")
    p_lrender.add_argument("--podcast", type=str, help="Podcast MP4 path")
    p_lrender.add_argument("--start", type=float, help="Start time in seconds")
    p_lrender.add_argument("--end", type=float, help="End time in seconds")
    p_lrender.add_argument("--title", type=str, help="Topic title")
    p_lrender.add_argument("--guest", type=str, help="Guest name")
    p_lrender.add_argument("--co-start", type=float, help="Cold open start sec")
    p_lrender.add_argument("--co-end", type=float, help="Cold open end sec")
    p_lrender.add_argument("--output", type=str, help="Output MP4 path")
    
    args = parser.parse_args()
    
    if args.command == "status":
        cmd_status(args)
    elif args.command == "list":
        cmd_list(args)
    elif args.command == "export-capcut":
        cmd_export_capcut(args)
    elif args.command == "open-capcut":
        cmd_open_capcut(args)
    elif args.command == "shamani-render":
        cmd_shamani_render(args)
    elif args.command == "auto-fleet":
        cmd_auto_fleet(args)
    elif args.command == "long-detect":
        cmd_long_detect(args)
    elif args.command == "long-render":
        cmd_long_render(args)
    else:
        cmd_status(args)

if __name__ == "__main__":
    main()
