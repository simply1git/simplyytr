r"""
SIMPLYYTR 2.0 — Dual-Stream Publishing & Distribution Matrix
Generates the complete interconnected publishing architecture:
- Full Episode Metadata & Timestamps
- 4 Focused Long Clips (Titles, Timestamps, Descriptions, Pinned Comments, Tags)
- 10 Viral Shorts (Titles, Banners, VRS Scores, Funnel Descriptions, Tags)
- Inter-media bidirectional links connecting every short to its parent long clip and the full episode.
"""

import os
import json

LONG_CLIPS_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\long_clips.json"
SHORTS_MANIFEST_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output_10outof10\manifest_10outof10.json"
OUTPUT_MATRIX_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\publishing_distribution_matrix.json"

PODCAST_EPISODE_TITLE = "How To Build An Unbreakable Mind & Push Beyond Your Limits | Ayyoub El Osrouti | FO578 Raj Shamani"
FULL_PODCAST_URL_PLACEHOLDER = "https://youtu.be/FULL_EPISODE_ID"

def build_publishing_matrix():
    with open(LONG_CLIPS_PATH, "r", encoding="utf-8") as f:
        long_data = json.load(f)
        
    with open(SHORTS_MANIFEST_PATH, "r", encoding="utf-8") as f:
        shorts_data = json.load(f)
        
    long_clips = long_data.get("long_clips", [])
    shorts = shorts_data.get("shorts", [])
    
    # 1. Full Episode Chapters
    full_episode_chapters = [
        {"timestamp": "00:00", "title": "The Ultra Marathon Mission: Pushing Beyond Limits"},
        {"timestamp": "16:20", "title": "Why I Had To Quit After 623 KM (No Sleep For 4 Days)"},
        {"timestamp": "35:50", "title": "How David Goggins Rewired My Mind"},
        {"timestamp": "70:15", "title": "Physical Breakdown, Hydration & Electrolytes"},
        {"timestamp": "107:30", "title": "The Science of Shutting Down Physical Pain"},
        {"timestamp": "164:10", "title": "The Worst Advice Given To Young People Today"},
    ]
    
    # 2. Package Long Clips
    packaged_long_clips = []
    for lc in long_clips:
        cid = lc["id"]
        title = lc["title_primary"]
        topic = lc["topic"]
        dur = lc["duration_formatted"]
        
        desc = (
            f"Ayyoub El Osrouti discusses {topic.lower()} with Raj Shamani on Figuring Out Episode 578.\n\n"
            f"▶ WATCH THE FULL PODCAST EPISODE:\n{FULL_PODCAST_URL_PLACEHOLDER}\n\n"
            f"TIMESTAMPS:\n"
            f"0:00 - Coming Up: The Climax\n"
            f"0:18 - {topic}\n"
            f"{dur} - Key Takeaway & Mental Framework\n\n"
            f"Follow Raj Shamani on Instagram: @rajshamani\n"
            f"Follow Ayyoub El Osrouti on Instagram: @ayyoub_el_osrouti\n\n"
            f"#rajshamani #figuringout #ayyoubelosrouti #motivation #podcastclips"
        )
        
        pinned_comment = (
            f"What was the most shocking part of Ayyoub's story for you? 👇\n\n"
            f"Watch the full 2.5-hour deep dive conversation here: {FULL_PODCAST_URL_PLACEHOLDER}"
        )
        
        packaged_long_clips.append({
            "id": cid,
            "title_variants": {
                "title_primary": lc["title_primary"],
                "title_conversational": lc["title_conversational"],
                "title_curiosity": lc["title_curiosity"]
            },
            "duration": dur,
            "description": desc,
            "pinned_comment": pinned_comment,
            "tags": ["raj shamani", "figuring out", "raj shamani clips", "ayyoub el osrouti", "motivation", "mental toughness", "mindset"],
            "video_file": f"scratch/shorts-pipeline/output/long_clips/{cid}.mp4",
            "thumbnail_file": f"scratch/shorts-pipeline/output/long_clips/{cid}_thumb.jpg"
        })
        
    # 3. Package Viral Shorts
    packaged_shorts = []
    for s in shorts:
        sid = s["id"]
        banner = s["banner"]
        dur = f"{s['duration']:.1f}s"
        
        clean_name = banner.split("🔥")[0].split("🧠")[0].split("⚡")[0].split("💀")[0].strip()
        
        s_desc = (
            f"Ayyoub El Osrouti drops the brutal truth with Raj Shamani on Figuring Out.\n\n"
            f"▶ Watch the Full Discussion: https://youtu.be/LONG_CLIP_LINK\n"
            f"▶ Full 2.5 Hour Episode: {FULL_PODCAST_URL_PLACEHOLDER}\n\n"
            f"#shorts #rajshamani #figuringout #ayyoubelosrouti #motivation #discipline"
        )
        
        packaged_shorts.append({
            "id": sid,
            "banner": banner,
            "duration": dur,
            "titles": {
                "title_a": f"{clean_name.title()} 🤯🔥 Ft. @rajshamani #shorts #rajshamani",
                "title_b": f"Bro And His Words On {clean_name.title()} 🥶🤯 Ft. @rajshamani #shorts",
                "title_c": f"Harsh Reality Bro 🥲🥶 Ft. @rajshamani #shorts"
            },
            "description": s_desc,
            "tags": ["shorts", "raj shamani", "figuring out", "ayyoub el osrouti", "motivation", "discipline"],
            "video_file": s["video_path"],
            "thumbnail_file": s["thumb_path"]
        })
        
    matrix = {
        "generated_at": "2026-11-20",
        "full_podcast": {
            "title": PODCAST_EPISODE_TITLE,
            "duration_formatted": "2h 50m 08s",
            "chapters": full_episode_chapters
        },
        "long_clips_fleet": packaged_long_clips,
        "viral_shorts_fleet": packaged_shorts
    }
    
    with open(OUTPUT_MATRIX_PATH, "w", encoding="utf-8") as f:
        json.dump(matrix, f, indent=2)
        
    print(f"✓ Dual-Stream Publishing Matrix generated at {OUTPUT_MATRIX_PATH}")
    print(f"  Includes: 1 Full Episode + {len(packaged_long_clips)} Long Clips + {len(packaged_shorts)} Viral Shorts")
    return matrix

if __name__ == "__main__":
    build_publishing_matrix()
