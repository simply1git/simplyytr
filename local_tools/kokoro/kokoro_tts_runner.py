#!/usr/bin/env python3
"""
Canonical Kokoro-82M ONNX TTS Runner for SIMPLYYTR 2.0
100% Offline, Studio-Grade Local Neural Speech Synthesis.
"""

import sys
import os
import argparse
import json
import time

def main():
    parser = argparse.ArgumentParser(description="Kokoro-82M ONNX Local TTS Runner")
    parser.add_argument("--model", type=str, default=None, help="Path to kokoro-v0_19 ONNX model")
    parser.add_argument("--voices", type=str, default=None, help="Path to voices.bin")
    parser.add_argument("--voice", type=str, default="am_michael", help="Voice identifier (e.g. am_michael, af_bella)")
    parser.add_argument("--speed", type=float, default=1.0, help="Speech rate multiplier (default 1.0)")
    parser.add_argument("--lang", type=str, default="en-us", help="Language code (default en-us)")
    parser.add_argument("--out", type=str, required=True, help="Destination WAV output path")
    parser.add_argument("--text", type=str, default=None, help="Text to synthesize")
    parser.add_argument("--text-file", type=str, default=None, help="Path to UTF-8 file containing text")
    parser.add_argument("--stdin", action="store_true", help="Read text from standard input")

    args = parser.parse_args()

    t_start = time.perf_counter()

    # Determine text input
    text = ""
    if args.text:
        text = args.text
    elif args.text_file:
        if not os.path.exists(args.text_file):
            print(json.dumps({"success": False, "error": f"Text file not found: {args.text_file}"}), file=sys.stderr)
            sys.exit(1)
        with open(args.text_file, "r", encoding="utf-8") as f:
            text = f.read()
    elif args.stdin or not sys.stdin.isatty():
        text = sys.stdin.read()

    text = text.strip()
    if not text:
        print(json.dumps({"success": False, "error": "TTS_EMPTY_TEXT: Input text is empty"}), file=sys.stderr)
        sys.exit(1)

    # Determine model and voices paths
    script_dir = os.path.dirname(os.path.abspath(__file__))
    model_path = args.model
    if not model_path:
        int8_cand = os.path.join(script_dir, "kokoro-v0_19.int8.onnx")
        full_cand = os.path.join(script_dir, "kokoro-v0_19.onnx")
        if os.path.exists(int8_cand):
            model_path = int8_cand
        elif os.path.exists(full_cand):
            model_path = full_cand
        else:
            model_path = int8_cand

    voices_path = args.voices
    if not voices_path:
        voices_path = os.path.join(script_dir, "voices.bin")

    if not os.path.exists(model_path):
        print(json.dumps({"success": False, "error": f"KOKORO_MODEL_NOT_FOUND: Model file does not exist at {model_path}"}), file=sys.stderr)
        sys.exit(1)

    if not os.path.exists(voices_path):
        print(json.dumps({"success": False, "error": f"KOKORO_VOICES_NOT_FOUND: Voices file does not exist at {voices_path}"}), file=sys.stderr)
        sys.exit(1)

    # Import dependencies safely
    try:
        import soundfile as sf
        from kokoro_onnx import Kokoro
    except ImportError as e:
        print(json.dumps({"success": False, "error": f"KOKORO_DEPENDENCY_MISSING: {str(e)}"}), file=sys.stderr)
        sys.exit(1)

    try:
        t_model_load_start = time.perf_counter()
        kokoro = Kokoro(model_path, voices_path)
        t_model_load = time.perf_counter() - t_model_load_start

        # Validate voice
        available_voices = kokoro.get_voices()
        target_voice = args.voice
        if target_voice not in available_voices:
            # Fallback mappings for convenience
            if target_voice in ["default", "male", "narrator"] and "am_michael" in available_voices:
                target_voice = "am_michael"
            elif target_voice in ["female"] and "af_bella" in available_voices:
                target_voice = "af_bella"
            elif len(available_voices) > 0:
                target_voice = available_voices[0]

        t_synth_start = time.perf_counter()
        samples, sample_rate = kokoro.create(
            text,
            voice=target_voice,
            speed=args.speed,
            lang=args.lang
        )
        t_synth = time.perf_counter() - t_synth_start

        # Ensure output directory exists
        out_dir = os.path.dirname(os.path.abspath(args.out))
        if out_dir and not os.path.exists(out_dir):
            os.makedirs(out_dir, exist_ok=True)

        # Write 16-bit PCM WAV
        sf.write(args.out, samples, sample_rate, subtype="PCM_16")

        duration_sec = len(samples) / float(sample_rate)
        t_total = time.perf_counter() - t_start

        result = {
            "success": True,
            "engine": "KOKORO",
            "voice": target_voice,
            "durationSec": round(duration_sec, 3),
            "sampleRate": sample_rate,
            "channels": 1,
            "samplesCount": len(samples),
            "modelLoadSec": round(t_model_load, 3),
            "synthesisSec": round(t_synth, 3),
            "totalSec": round(t_total, 3),
            "realTimeFactor": round(t_synth / max(duration_sec, 0.001), 3),
            "outputPath": os.path.abspath(args.out)
        }

        print(json.dumps(result))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"success": False, "error": f"KOKORO_SYNTHESIS_FAILED: {str(e)}"}), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
