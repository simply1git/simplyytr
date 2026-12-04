"""
Master Pipeline Orchestrator — Runs the full podcast-to-shorts pipeline.

Steps:
1. Transcribe podcast (if not already done)
2. Detect viral moments  
3. Render all clips
4. Generate summary report
"""
import json
import subprocess
import sys
import os
import time

PYTHON = r"d:\Projects\SIMPLYYTR\scratch\test_kokoro_venv\Scripts\python.exe"
SCRIPTS_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\scripts"
TRANSCRIPTS_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts"
ANALYSIS_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis"
OUTPUT_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output"

def run_step(name: str, script: str, args: list = None):
    """Run a pipeline step and report results."""
    print(f"\n{'='*60}")
    print(f"STEP: {name}")
    print(f"{'='*60}")
    
    cmd = [PYTHON, os.path.join(SCRIPTS_DIR, script)]
    if args:
        cmd.extend(args)
    
    start_time = time.time()
    result = subprocess.run(cmd, capture_output=False, timeout=7200)  # 2h timeout
    elapsed = time.time() - start_time
    
    print(f"\n  Completed in {elapsed:.1f}s (exit code: {result.returncode})")
    
    if result.returncode != 0:
        print(f"  ⚠ Step '{name}' failed!")
        return False
    return True

def main():
    print(f"╔══════════════════════════════════════════════════════╗")
    print(f"║  PODCAST → VIRAL SHORTS PIPELINE                    ║")
    print(f"║  Raj Shamani × Ayyoub El Osrouti                    ║")
    print(f"╚══════════════════════════════════════════════════════╝")
    print(f"Started: {time.strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Step 1: Transcription
    transcript_path = os.path.join(TRANSCRIPTS_DIR, "podcast_transcript.json")
    if os.path.exists(transcript_path):
        with open(transcript_path) as f:
            data = json.load(f)
        print(f"\n✓ Transcript already exists: {data['total_words']} words, {data['total_segments']} segments")
    else:
        if not run_step("Transcribe Podcast", "transcribe_podcast.py"):
            print("FATAL: Transcription failed. Cannot continue.")
            sys.exit(1)
    
    # Step 2: Viral Moment Detection
    viral_path = os.path.join(ANALYSIS_DIR, "viral_moments.json")
    if os.path.exists(viral_path):
        with open(viral_path) as f:
            data = json.load(f)
        print(f"\n✓ Viral moments already detected: {data['total_clips']} clips")
        # Ask if we should re-detect
        if "--force" not in sys.argv:
            print("  (use --force to re-detect)")
        else:
            if not run_step("Detect Viral Moments", "detect_viral_moments.py"):
                print("WARNING: Viral moment detection failed.")
    else:
        if not run_step("Detect Viral Moments", "detect_viral_moments.py"):
            print("FATAL: Viral moment detection failed. Cannot continue.")
            sys.exit(1)
    
    # Step 3: Render Clips
    # Check if specific clips requested
    clip_args = [a for a in sys.argv[1:] if a.startswith("clip_")]
    if not run_step("Render Clips", "edit_clips.py", clip_args or None):
        print("WARNING: Some clips may have failed to render.")
    
    # Step 4: Summary
    print(f"\n{'='*60}")
    print(f"PIPELINE COMPLETE")
    print(f"{'='*60}")
    
    report_path = os.path.join(OUTPUT_DIR, "render_report.json")
    if os.path.exists(report_path):
        with open(report_path) as f:
            report = json.load(f)
        print(f"  Total clips: {report['total_clips']}")
        print(f"  Successful: {report['successful']}")
        print(f"  Failed: {report['failed']}")
        print(f"  Output: {OUTPUT_DIR}")
    
    # List output files
    mp4s = [f for f in os.listdir(OUTPUT_DIR) if f.endswith('.mp4')]
    if mp4s:
        total_size = sum(os.path.getsize(os.path.join(OUTPUT_DIR, f)) for f in mp4s)
        print(f"\n  Generated {len(mp4s)} MP4 files ({total_size/(1024*1024):.1f} MB total)")
        for f in sorted(mp4s)[:10]:
            size = os.path.getsize(os.path.join(OUTPUT_DIR, f)) / (1024*1024)
            print(f"    {f} — {size:.1f} MB")
        if len(mp4s) > 10:
            print(f"    ... and {len(mp4s)-10} more")

if __name__ == "__main__":
    main()
