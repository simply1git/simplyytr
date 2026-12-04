#!/usr/bin/env python3
"""
SIMPLYYTR 2.0 — Acoustic Subtitle Aligner
Uses local faster-whisper to extract acoustic word timestamps and reconcile them
with a canonical reference script using monotonic sequence alignment.

Operating Principle:
1. Transcribes local WAV audio offline with word-level timestamps.
2. Reconciles recognizer output with known author script tokens.
3. Preserves original script casing, punctuation, numbers, and contractions.
4. Interpolates missing/unrecognized words within acoustic anchor windows.
5. Strictly enforces monotonic timestamps (start >= 0, end > start, start <= next_start).
6. 100% offline, zero network requests.
"""

import sys
import os
import json
import re
import difflib
import time
import argparse
import glob

# Neutralize PyAV metadata_errors deprecation across all av versions
try:
    import av
    _orig_av_open = av.open
    def _safe_av_open(*args, **kwargs):
        kwargs.pop("metadata_errors", None)
        return _orig_av_open(*args, **kwargs)
    av.open = _safe_av_open
except Exception:
    pass

def resolve_whisper_model_path(requested_path=None):
    """Resolves local model directory with fail-safe fallback order."""
    if requested_path and os.path.exists(requested_path):
        return requested_path
    
    env_path = os.environ.get("WHISPER_MODEL_PATH")
    if env_path and os.path.exists(env_path):
        return env_path
    
    local_path = os.path.join(os.getcwd(), "local_tools", "whisper", "tiny.en")
    if os.path.exists(local_path):
        return local_path

    # HF cache snapshot fallback
    cache_glob = os.path.expanduser("~/.cache/huggingface/hub/models--Systran--faster-whisper-tiny.en/snapshots/*")
    matches = glob.glob(cache_glob)
    if matches:
        return matches[0]

    return None

def normalize_token(token):
    """Strips non-alphanumeric characters and lowercases for alignment comparison."""
    return re.sub(r"[^a-z0-9]", "", token.lower())

def tokenize_reference_script(raw_text):
    """
    Tokenizes script into words while preserving attached punctuation,
    casing, and splitting em-dashes and en-dashes cleanly.
    """
    if not raw_text or not raw_text.strip():
        return []
    
    # Split on whitespace, em-dashes, en-dashes, or double dashes
    raw_tokens = re.split(r"(\s+|[\u2014\u2013—–]|--)", raw_text.strip())
    words = []
    for t in raw_tokens:
        clean = t.strip()
        if not clean:
            continue
        if clean in ("—", "–", "--", "\u2014", "\u2013"):
            if words:
                words[-1] = words[-1] + " —"
            continue
        words.append(clean)
    return words

def reconcile_script_with_acoustic_words(script_words, acoustic_words, total_duration):
    """
    Monotonic alignment of reference script words to acoustic words from Whisper.
    Uses SequenceMatcher on normalized tokens, secondary compound-word matching,
    and proportional anchor-bounded interpolation for missing words.
    """
    if not script_words:
        return []

    if not acoustic_words:
        # Fallback to linear distribution if acoustic recognizer returned no words
        avg_dur = max(0.1, total_duration / len(script_words))
        res = []
        for i, w in enumerate(script_words):
            s = round(i * avg_dur, 3)
            e = round(min(total_duration, (i + 1) * avg_dur), 3)
            res.append({"word": w, "start": s, "end": e, "matched": False, "confidence": 0.0})
        return res

    script_norms = [normalize_token(w) for w in script_words]
    acoustic_norms = [normalize_token(w["word"]) for w in acoustic_words]

    matcher = difflib.SequenceMatcher(None, script_norms, acoustic_norms)
    blocks = matcher.get_matching_blocks()

    aligned = [
        {"word": w, "start": None, "end": None, "matched": False, "confidence": 0.0}
        for w in script_words
    ]

    for block in blocks:
        for offset in range(block.size):
            s_idx = block.a + offset
            a_idx = block.b + offset
            aligned[s_idx]["start"] = round(acoustic_words[a_idx]["start"], 3)
            aligned[s_idx]["end"] = round(acoustic_words[a_idx]["end"], 3)
            aligned[s_idx]["matched"] = True
            aligned[s_idx]["confidence"] = round(acoustic_words[a_idx]["prob"], 4)

    # Secondary pass for compound words:
    # A) Hyphenated/dashed compound script tokens (e.g. 'micro-thin' -> 'micro' + 'thin', 'pressure-and' -> 'pressure' + 'and')
    for i, item in enumerate(aligned):
        if not item["matched"] and any(sep in item["word"] for sep in ("-", "—", "–")):
            parts = [normalize_token(p) for p in re.split(r"[-—–]", item["word"]) if p]
            if not parts:
                continue
            for a_idx in range(max(0, i - 15), min(len(acoustic_words) - len(parts) + 1, i + 15)):
                if [acoustic_norms[a_idx + p_idx] for p_idx in range(len(parts))] == parts:
                    item["start"] = round(acoustic_words[a_idx]["start"], 3)
                    item["end"] = round(acoustic_words[a_idx + len(parts) - 1]["end"], 3)
                    item["matched"] = True
                    item["confidence"] = round(min(acoustic_words[a_idx + p_idx]["prob"] for p_idx in range(len(parts))), 4)
                    break

    # B) Single script token matched to two adjacent acoustic tokens (e.g. 'jetliners' -> 'jet' + 'liners')
    for i, item in enumerate(aligned):
        if not item["matched"]:
            norm = normalize_token(item["word"])
            if len(norm) >= 6:
                for a_idx in range(max(0, i - 15), min(len(acoustic_words) - 1, i + 15)):
                    comb = acoustic_norms[a_idx] + acoustic_norms[a_idx + 1]
                    if comb == norm:
                        item["start"] = round(acoustic_words[a_idx]["start"], 3)
                        item["end"] = round(acoustic_words[a_idx + 1]["end"], 3)
                        item["matched"] = True
                        item["confidence"] = round(min(acoustic_words[a_idx]["prob"], acoustic_words[a_idx + 1]["prob"]), 4)
                        break

    # Anchor-bounded interpolation for unmatched words
    last_anchor_end = 0.0
    last_anchor_idx = -1

    for i in range(len(aligned)):
        if aligned[i]["matched"]:
            if last_anchor_idx < i - 1:
                gap_start = last_anchor_end
                gap_end = aligned[i]["start"]
                gap_dur = max(0.05, gap_end - gap_start)
                unmatched_slice = aligned[last_anchor_idx + 1: i]
                total_chars = sum(len(u["word"]) for u in unmatched_slice) or 1
                curr_t = gap_start
                for u in unmatched_slice:
                    u_dur = max(0.04, gap_dur * (len(u["word"]) / total_chars))
                    u["start"] = round(curr_t, 3)
                    u["end"] = round(min(gap_end, curr_t + u_dur), 3)
                    u["matched"] = False
                    u["confidence"] = 0.5
                    curr_t = u["end"]
            last_anchor_end = aligned[i]["end"]
            last_anchor_idx = i

    # Trailing unmatched words
    if last_anchor_idx < len(aligned) - 1:
        gap_start = last_anchor_end
        gap_end = total_duration
        gap_dur = max(0.05, gap_end - gap_start)
        unmatched_slice = aligned[last_anchor_idx + 1:]
        total_chars = sum(len(u["word"]) for u in unmatched_slice) or 1
        curr_t = gap_start
        for u in unmatched_slice:
            u_dur = max(0.04, gap_dur * (len(u["word"]) / total_chars))
            u["start"] = round(curr_t, 3)
            u["end"] = round(min(gap_end, curr_t + u_dur), 3)
            u["matched"] = False
            u["confidence"] = 0.5
            curr_t = u["end"]

    # Strict Monotonic Invariants Enforcement
    for i in range(len(aligned)):
        # Clamp start >= 0
        if aligned[i]["start"] is None or aligned[i]["start"] < 0:
            aligned[i]["start"] = 0.0
        # Enforce non-decreasing starts
        if i > 0 and aligned[i]["start"] < aligned[i - 1]["start"]:
            aligned[i]["start"] = aligned[i - 1]["start"]
        # Enforce minimum word duration
        if aligned[i]["end"] is None or aligned[i]["end"] <= aligned[i]["start"]:
            aligned[i]["end"] = round(aligned[i]["start"] + 0.05, 3)
        # Clamp within total duration
        if total_duration > 0 and aligned[i]["end"] > total_duration:
            aligned[i]["end"] = total_duration
            if aligned[i]["start"] >= aligned[i]["end"]:
                aligned[i]["start"] = max(0.0, round(aligned[i]["end"] - 0.05, 3))

    return aligned

def align_audio(audio_path, script_text, model_path=None):
    """Executes faster-whisper transcription and script reconciliation."""
    if not os.path.exists(audio_path):
        return {
            "success": False,
            "error": f"Audio file not found: {audio_path}",
            "isAcoustic": False
        }

    resolved_model = resolve_whisper_model_path(model_path)
    if not resolved_model or not os.path.exists(resolved_model):
        return {
            "success": False,
            "error": f"WHISPER_MODEL_NOT_FOUND: faster-whisper model not found at {resolved_model}",
            "isAcoustic": False
        }

    script_words = tokenize_reference_script(script_text)
    if not script_words:
        return {
            "success": False,
            "error": "EMPTY_SCRIPT: Reference narration script text is empty.",
            "isAcoustic": False
        }

    try:
        from faster_whisper import WhisperModel
    except ImportError as e:
        return {
            "success": False,
            "error": f"DEPENDENCY_MISSING: faster-whisper is not installed in the active environment ({e}).",
            "isAcoustic": False
        }

    t0 = time.time()
    try:
        model = WhisperModel(
            resolved_model,
            device="cpu",
            compute_type="int8",
            local_files_only=True
        )
    except Exception as e:
        return {
            "success": False,
            "error": f"MODEL_LOAD_FAILED: Could not load WhisperModel from {resolved_model}: {e}",
            "isAcoustic": False
        }

    # Transcribe without initial_prompt to prevent autoregressive hallucination loops on tiny models
    try:
        segments, info = model.transcribe(
            audio_path,
            word_timestamps=True,
            initial_prompt=None
        )

        acoustic_words = []
        for s in segments:
            for w in s.words:
                acoustic_words.append({
                    "word": w.word.strip(),
                    "start": float(w.start),
                    "end": float(w.end),
                    "prob": float(getattr(w, "probability", 1.0))
                })

        audio_duration = float(info.duration)
    except Exception as e:
        return {
            "success": False,
            "error": f"TRANSCRIPTION_FAILED: faster-whisper transcription failed: {e}",
            "isAcoustic": False
        }

    aligned_words = reconcile_script_with_acoustic_words(script_words, acoustic_words, audio_duration)
    t1 = time.time()

    matched_count = sum(1 for w in aligned_words if w["matched"])
    match_rate = round(matched_count / max(len(aligned_words), 1), 4)

    return {
        "success": True,
        "method": "ACOUSTIC_WHISPER_RECONCILED",
        "isAcoustic": True,
        "model": "Systran/faster-whisper-tiny.en",
        "audioDurationSec": round(audio_duration, 3),
        "alignmentDurationSec": round(t1 - t0, 3),
        "realTimeFactor": round((t1 - t0) / max(audio_duration, 0.001), 3),
        "totalScriptWords": len(aligned_words),
        "matchedWords": matched_count,
        "interpolatedWords": len(aligned_words) - matched_count,
        "matchRate": match_rate,
        "words": aligned_words
    }

def main():
    parser = argparse.ArgumentParser(description="SIMPLYYTR 2.0 Acoustic Subtitle Aligner")
    parser.add_argument("--audio", required=True, help="Path to input audio WAV file")
    parser.add_argument("--text", default=None, help="Reference narration text (or pass via stdin)")
    parser.add_argument("--model-path", default=None, help="Custom path to faster-whisper model directory")
    parser.add_argument("--output", default=None, help="Path to save output JSON (defaults to stdout)")

    args = parser.parse_args()

    # Read reference text from stdin if not provided as argument
    script_text = args.text
    if not script_text:
        if not sys.stdin.isatty():
            script_text = sys.stdin.read().strip()
        else:
            script_text = ""

    result = align_audio(args.audio, script_text, args.model_path)

    out_json = json.dumps(result, indent=2)
    if args.output:
        out_dir = os.path.dirname(os.path.abspath(args.output))
        os.makedirs(out_dir, exist_ok=True)
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(out_json)
    else:
        print(out_json)

    if not result.get("success"):
        sys.exit(1)

if __name__ == "__main__":
    main()
