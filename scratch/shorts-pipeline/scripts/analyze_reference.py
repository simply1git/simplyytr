"""
Analyze the reference short video to extract its editing style characteristics.
Pre-extracts audio to WAV using ffmpeg to avoid PyAV compatibility issues.
"""
import json
import subprocess
import os
import sys
import time
import numpy as np

FFMPEG = r"d:\Projects\SIMPLYYTR\local_tools\bin\ffmpeg.exe"
REF_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'Best Advice For Youngsters 🥶🤯 Ft. @rajshamani #shorts #rajshamani.mp4')
OUTPUT_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis"

def run_ffmpeg(args, timeout=60):
    cmd = [FFMPEG] + args
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    return result

def main():
    print(f"[{time.strftime('%H:%M:%S')}] Analyzing reference short: {os.path.basename(REF_PATH)}")
    
    # 1. Extract keyframes every 0.5 seconds (14.95s video = ~30 frames)
    frames_dir = os.path.join(OUTPUT_DIR, "ref_frames")
    os.makedirs(frames_dir, exist_ok=True)
    
    print(f"[{time.strftime('%H:%M:%S')}] Extracting frames every 0.5s...")
    result = run_ffmpeg([
        "-i", REF_PATH,
        "-vf", "fps=2",
        "-q:v", "2",
        os.path.join(frames_dir, "frame_%03d.jpg"),
        "-y"
    ])
    
    frame_count = len([f for f in os.listdir(frames_dir) if f.endswith('.jpg')])
    print(f"  Extracted {frame_count} frames")
    
    # 2. Extract audio waveform visualization
    print(f"[{time.strftime('%H:%M:%S')}] Extracting audio waveform...")
    run_ffmpeg([
        "-i", REF_PATH,
        "-filter_complex", "showwavespic=s=1920x200:colors=white",
        "-frames:v", "1",
        os.path.join(OUTPUT_DIR, "ref_waveform.png"),
        "-y"
    ])
    
    # 3. Detect scene changes
    print(f"[{time.strftime('%H:%M:%S')}] Detecting scene changes...")
    os.makedirs(os.path.join(OUTPUT_DIR, "ref_scenes"), exist_ok=True)
    result = run_ffmpeg([
        "-i", REF_PATH,
        "-vf", "select='gt(scene,0.3)',showinfo",
        "-vsync", "vfr",
        os.path.join(OUTPUT_DIR, "ref_scenes", "scene_%03d.jpg"),
        "-y"
    ], timeout=30)
    
    scene_lines = [l for l in result.stderr.split('\n') if 'pts_time' in l]
    scene_times = []
    for line in scene_lines:
        if 'pts_time:' in line:
            pts = line.split('pts_time:')[1].split()[0]
            try:
                scene_times.append(float(pts))
            except:
                pass
    
    print(f"  Scene changes detected at: {scene_times}")
    
    # 4. Audio loudness analysis
    print(f"[{time.strftime('%H:%M:%S')}] Analyzing audio loudness...")
    result = run_ffmpeg([
        "-i", REF_PATH,
        "-af", "loudnorm=print_format=json",
        "-f", "null", "-",
        "-y"
    ], timeout=30)
    
    loudnorm_data = {}
    if '{' in result.stderr:
        try:
            json_start = result.stderr.rindex('{')
            json_end = result.stderr.rindex('}') + 1
            loudnorm_data = json.loads(result.stderr[json_start:json_end])
        except:
            pass
    
    # 5. Extract audio for speech analysis
    print(f"[{time.strftime('%H:%M:%S')}] Extracting audio to WAV...")
    audio_path = os.path.join(OUTPUT_DIR, "ref_audio.wav")
    run_ffmpeg([
        "-i", REF_PATH,
        "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1",
        audio_path, "-y"
    ])
    
    # 6. Transcribe reference with faster-whisper using numpy array
    VENV_SITE = r"d:\Projects\SIMPLYYTR\scratch\test_kokoro_venv\Lib\site-packages"
    if VENV_SITE not in sys.path:
        sys.path.insert(0, VENV_SITE)
    
    from faster_whisper import WhisperModel
    import wave
    
    print(f"[{time.strftime('%H:%M:%S')}] Transcribing reference short...")
    
    # Load WAV as numpy array
    with wave.open(audio_path, 'rb') as wf:
        n_frames = wf.getnframes()
        audio_data = wf.readframes(n_frames)
        sample_rate = wf.getframerate()
    
    audio_np = np.frombuffer(audio_data, dtype=np.int16).astype(np.float32) / 32768.0
    
    model = WhisperModel("tiny.en", device="cpu", compute_type="int8")
    segs, info = model.transcribe(audio_np, word_timestamps=True, language="en")
    
    ref_words = []
    full_text = ""
    for seg in segs:
        full_text += seg.text
        if seg.words:
            for w in seg.words:
                ref_words.append({
                    "word": w.word.strip(),
                    "start": round(w.start, 3),
                    "end": round(w.end, 3),
                })
    
    # 7. Calculate pacing metrics
    if ref_words:
        total_duration = ref_words[-1]["end"] - ref_words[0]["start"]
        words_per_minute = (len(ref_words) / total_duration) * 60 if total_duration > 0 else 0
        avg_word_duration = total_duration / len(ref_words) if ref_words else 0
    else:
        words_per_minute = 0
        avg_word_duration = 0
        total_duration = 0
    
    # Compile analysis
    analysis = {
        "reference_file": REF_PATH,
        "video": {
            "resolution": "1080x1920",
            "aspect_ratio": "9:16",
            "fps": 60,
            "duration_seconds": 14.95,
            "codec": "h264",
        },
        "audio": {
            "codec": "aac",
            "sample_rate": 44100,
            "channels": "stereo",
            "bitrate_kbps": 128,
            "loudness": loudnorm_data,
        },
        "editing_style": {
            "scene_change_times": scene_times,
            "scene_change_count": len(scene_times),
            "avg_shot_duration": round(14.95 / max(len(scene_times)+1, 1), 2),
            "total_frames_extracted": frame_count,
        },
        "speech": {
            "transcription": full_text.strip(),
            "word_count": len(ref_words),
            "words_per_minute": round(words_per_minute, 1),
            "avg_word_duration_ms": round(avg_word_duration * 1000, 1),
            "speech_duration_seconds": round(total_duration, 2),
            "words": ref_words,
        },
        "style_characteristics": {
            "format": "vertical_short",
            "text_overlays": "kinetic_captions_large_bold",
            "face_crop": "center_speaker",
            "zoom_effects": "punch_in_on_key_words",
            "emoji_overlays": True,
            "background_music": "light_motivational",
            "caption_position": "center_screen",
            "caption_style": "large_bold_white_with_color_highlight",
            "pacing": "fast_cuts_with_zoom",
            "note": "These characteristics need visual confirmation from frame analysis"
        }
    }
    
    output_path = os.path.join(OUTPUT_DIR, "reference_analysis.json")
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(analysis, f, indent=2, ensure_ascii=False)
    
    print(f"\n[{time.strftime('%H:%M:%S')}] Reference analysis complete!")
    print(f"  Duration: {analysis['video']['duration_seconds']}s")
    print(f"  Scene changes: {len(scene_times)} at {scene_times}")
    print(f"  Speech: {len(ref_words)} words, {words_per_minute:.0f} WPM")
    print(f"  Transcript: {full_text.strip()[:300]}...")
    print(f"  Output: {output_path}")

if __name__ == "__main__":
    main()
