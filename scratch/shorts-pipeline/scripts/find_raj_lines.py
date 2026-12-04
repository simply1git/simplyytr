import json

with open(r'D:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json', 'r', encoding='utf-8') as f:
    t = json.load(f)

for s in t['segments']:
    if 245 <= s['start'] <= 355:
        print(f"{s['start']:.1f} -> {s['end']:.1f}: {s['text']}")
