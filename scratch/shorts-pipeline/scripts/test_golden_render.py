import os
import json
import subprocess
import time

OUTPUT_DIR = 'scratch/shorts-pipeline/output_10outof10'
PODCAST_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')

# Load transcript
tdata = json.load(open('scratch/shorts-pipeline/transcripts/podcast_transcript.json', 'r', encoding='utf-8'))
segments = tdata['segments']

# Short 001: 298.0 to 332.0 (34s)
start = 298.0
end = 332.0
dur = end - start

words = []
for s in segments:
    if s['end'] >= start - 1.0 and s['start'] <= end + 1.0:
        for w in s.get('words', []):
            if w['start'] >= start and w['end'] <= end:
                words.append(w)

print(f"Found {len(words)} words for short 001")

# Build ASS with Golden Lower-Center Alignment (Alignment=2, MarginV=520)
ass_lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "WrapStyle: 0",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: TopBadge,Arial,36,&H00FFFFFF&,&H00000000&,&H00000000&,&HA0000000,1,0,0,0,100,100,2,0,1,2,1,8,40,40,120,1",
    "Style: SubCore,Arial,72,&H00FFFFFF&,&H00000000&,&H00000000&,&H80000000,1,0,0,0,100,100,1,0,1,4,2,2,50,50,520,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
]

# Clean Top Capsule
ass_lines.append(f"Dialogue: 1,0:00:00.00,0:00:{int(dur):02d}.00,TopBadge,,0,0,0,,{{\\c&H0000E6FF&}}● {{\\c&H00FFFFFF&}}BE DELUSIONAL AND GO ALL IN")

# Word groups (2-3 words per cue)
chunk_size = 3
for i in range(0, len(words), chunk_size):
    chunk = words[i:i+chunk_size]
    for w_idx, target in enumerate(chunk):
        t_start = target['start'] - start
        t_end = chunk[w_idx + 1]['start'] - start if w_idx + 1 < len(chunk) else target['end'] - start + 0.15
        if t_end <= t_start:
            t_end = t_start + 0.25
            
        m1 = int(t_start // 60)
        s1 = t_start % 60
        m2 = int(t_end // 60)
        s2 = t_end % 60
        s_str = f"0:{m1:02d}:{s1:05.2f}"
        e_str = f"0:{m2:02d}:{s2:05.2f}"
        
        parts_core = []
        for j, w in enumerate(chunk):
            w_str = w['word'].upper()
            if j == w_idx:
                parts_core.append(f"{{\\c&H0000E6FF&\\fscx112\\fscy112}}{w_str}{{\\r}}")
            else:
                parts_core.append(f"{{\\c&H00FFFFFF&}}{w_str}{{\\r}}")
                
        line_core = " ".join(parts_core)
        ass_lines.append(f"Dialogue: 1,{s_str},{e_str},SubCore,,0,0,0,,{line_core}")

ass_path = os.path.join(OUTPUT_DIR, 'short_001_golden.ass')
with open(ass_path, 'w', encoding='utf-8') as f:
    f.write("\n".join(ass_lines))

print("Saved golden ASS:", ass_path)

# Test Render with FFmpeg (first 10 seconds)
out_mp4 = os.path.join(OUTPUT_DIR, 'short_001_golden_test.mp4')
escaped_ass = os.path.abspath(ass_path).replace('\\', '/').replace(':', '\\:')

filter_complex = (
    f"[0:v]split=2[fg_src][bg_src];"
    f"[bg_src]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:5,eq=brightness=-0.32:saturation=0.3[bg];"
    f"[fg_src]crop=860:1080:(1920-860)/2:0,scale=1080:1400[fg];"
    f"[bg][fg]overlay=0:260,eq=contrast=1.18:saturation=1.25,ass='{escaped_ass}'[vgraded];"
    f"[0:a]volume=1.25[aout]"
)

cmd = [
    'ffmpeg', '-y',
    '-ss', str(start), '-t', '10',
    '-i', PODCAST_PATH,
    '-filter_complex', filter_complex,
    '-map', '[vgraded]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20',
    '-c:a', 'aac', '-b:a', '192k',
    out_mp4
]

t0 = time.time()
res = subprocess.run(cmd, capture_output=True, text=True)
print(f"Rendered in {time.time()-t0:.1f}s, code: {res.returncode}")
if res.returncode == 0:
    print("Output size:", os.path.getsize(out_mp4))
    frame_path = 'scratch/shorts-pipeline/analysis/golden_frame_3s.jpg'
    subprocess.run(['ffmpeg', '-y', '-ss', '3', '-i', out_mp4, '-frames:v', '1', '-q:v', '2', frame_path], capture_output=True)
    print("Frame extracted to:", frame_path, "size:", os.path.getsize(frame_path))
else:
    print("FFmpeg error:", res.stderr[-300:])
