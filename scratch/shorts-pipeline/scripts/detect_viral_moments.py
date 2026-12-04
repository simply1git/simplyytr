"""
Viral Moment Detector — Analyzes a podcast transcript to identify viral-worthy clip segments.

Scoring criteria:
- Strong opening hooks (advice, imperative statements, provocative claims)
- Emotional intensity (personal stories, revelations, challenges)
- Quotability (standalone wisdom that makes sense without context)
- Conciseness (ideal shorts are 15-60 seconds)
- Topic variety (diverse clips, not all from same section)
"""
import json
import re
import os
import time
from typing import List, Dict, Tuple

TRANSCRIPT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\transcripts\podcast_transcript.json"
OUTPUT_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\viral_moments.json"

# ═══════════════════════════════════════════════════════════════
# VIRAL INDICATORS — keywords and patterns that signal engagement
# ═══════════════════════════════════════════════════════════════

HOOK_WORDS = {
    # Imperative/Advice
    "never", "always", "stop", "start", "don't", "do", "must", "should",
    "need", "have to", "listen", "remember", "understand", "realize",
    # Emotional intensity
    "unbreakable", "limits", "push", "beyond", "breakthrough", "transform",
    "destroy", "crush", "dominate", "conquer", "overcome", "struggle",
    "pain", "suffering", "sacrifice", "discipline", "mindset", "mental",
    "fear", "courage", "brave", "warrior", "fight", "battle", "win",
    # Success/Money
    "million", "billion", "rich", "wealthy", "success", "failure",
    "money", "business", "invest", "growth", "scale", "hustle",
    # Personal/Relatable
    "my life", "i was", "i felt", "my story", "truth is", "honestly",
    "secret", "nobody", "everyone", "mistake", "lesson", "learned",
    "changed", "pivotal", "turning point", "moment",
    # Provocative
    "wrong", "lie", "truth", "myth", "actually", "reality",
    "most people", "99%", "1%", "majority", "few people",
    # Youth-targeted (Raj Shamani audience)
    "young", "youngster", "age", "college", "career", "job",
    "passion", "purpose", "goal", "dream", "ambition",
}

# Phrases that signal strong standalone content
STRONG_PATTERNS = [
    r"(?:the )?(?:best|worst|biggest|most important) (?:advice|lesson|mistake|thing)",
    r"(?:if you|when you) (?:want|are|feel|think|believe)",
    r"(?:here'?s|this is) (?:the|what|how|why)",
    r"(?:the )?(?:number one|first|only|single)",
    r"(?:i'?ll tell you|let me tell you|i'?m going to tell you)",
    r"(?:the problem is|the issue is|the thing is)",
    r"(?:rule number|step number|point number)",
    r"(?:don'?t|never|stop) (?:\w+ ){0,3}(?:until|unless|before)",
]


def load_transcript() -> Dict:
    """Load the transcript JSON."""
    with open(TRANSCRIPT_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def build_text_windows(segments: List[Dict], 
                        min_duration: float = 12.0, 
                        max_duration: float = 60.0,
                        step_segments: int = 1) -> List[Dict]:
    """
    Build overlapping text windows from segments.
    Each window represents a potential clip.
    """
    windows = []
    n = len(segments)
    
    for i in range(n):
        text_parts = []
        word_list = []
        end_idx = i
        
        for j in range(i, n):
            seg = segments[j]
            duration = seg["end"] - segments[i]["start"]
            
            if duration > max_duration:
                break
            
            text_parts.append(seg["text"])
            if seg.get("words"):
                word_list.extend(seg["words"])
            end_idx = j
            
            # Only emit windows that meet minimum duration
            if duration >= min_duration:
                windows.append({
                    "start_seg_idx": i,
                    "end_seg_idx": end_idx,
                    "start_time": segments[i]["start"],
                    "end_time": seg["end"],
                    "duration": round(seg["end"] - segments[i]["start"], 2),
                    "text": " ".join(text_parts),
                    "words": word_list.copy(),
                    "word_count": len(word_list),
                })
    
    return windows


def score_window(window: Dict) -> Tuple[float, Dict]:
    """
    Score a text window for viral potential.
    Returns (score, breakdown).
    """
    text = window["text"].lower()
    text_words = set(re.findall(r'\b\w+\b', text))
    duration = window["duration"]
    word_count = window["word_count"]
    
    scores = {}
    
    # 1. HOOK WORD DENSITY (0-30 points)
    hook_matches = sum(1 for w in HOOK_WORDS if w.lower() in text)
    hook_density = hook_matches / max(word_count, 1) * 100
    scores["hook_words"] = min(hook_matches * 2, 30)
    
    # 2. STRONG PATTERN MATCHES (0-25 points)
    pattern_matches = sum(1 for p in STRONG_PATTERNS if re.search(p, text, re.IGNORECASE))
    scores["strong_patterns"] = min(pattern_matches * 8, 25)
    
    # 3. DURATION SWEET SPOT (0-15 points)
    # Ideal: 15-45 seconds. Penalty for too short or too long.
    if 15 <= duration <= 30:
        scores["duration"] = 15
    elif 30 < duration <= 45:
        scores["duration"] = 12
    elif 12 <= duration < 15:
        scores["duration"] = 10
    elif 45 < duration <= 60:
        scores["duration"] = 8
    else:
        scores["duration"] = 3
    
    # 4. OPENING HOOK STRENGTH (0-15 points)
    first_sentence = text.split('.')[0] if '.' in text else text[:100]
    first_words = first_sentence.split()[:8]
    first_phrase = " ".join(first_words).lower()
    
    opening_score = 0
    if any(w in first_phrase for w in ["don't", "never", "stop", "listen", "here's", "the best", "the worst"]):
        opening_score += 10
    if any(w in first_phrase for w in ["you", "your", "i"]):
        opening_score += 5
    scores["opening_hook"] = min(opening_score, 15)
    
    # 5. EMOTIONAL INTENSITY (0-10 points)
    emotion_words = {"feel", "felt", "love", "hate", "angry", "scared", "afraid",
                     "excited", "passionate", "obsessed", "destroyed", "broken",
                     "incredible", "amazing", "insane", "crazy", "unbelievable"}
    emotion_count = len(emotion_words.intersection(text_words))
    scores["emotion"] = min(emotion_count * 3, 10)
    
    # 6. QUOTABILITY — does it make sense standalone? (0-10 points)
    # Heuristic: contains a complete thought (has both subject and predicate)
    has_pronoun = any(w in text_words for w in {"you", "i", "we", "they", "he", "she", "it"})
    has_verb = any(w in text_words for w in {"is", "are", "was", "do", "don't", "can", "will", "should", "must"})
    scores["quotability"] = 10 if (has_pronoun and has_verb) else 3
    
    total = sum(scores.values())
    return total, scores


def deduplicate_moments(moments: List[Dict], 
                          min_gap: float = 30.0,
                          max_clips: int = 50) -> List[Dict]:
    """
    Remove overlapping clips, keeping the highest-scored ones.
    """
    moments.sort(key=lambda m: m["score"], reverse=True)
    selected = []
    
    for m in moments:
        # Check if this overlaps with any already-selected clip
        overlaps = False
        for s in selected:
            # Check temporal overlap
            if (m["start_time"] < s["end_time"] and m["end_time"] > s["start_time"]):
                # Significant overlap (>50% of either clip)
                overlap_start = max(m["start_time"], s["start_time"])
                overlap_end = min(m["end_time"], s["end_time"])
                overlap_dur = overlap_end - overlap_start
                if overlap_dur > min(m["duration"], s["duration"]) * 0.5:
                    overlaps = True
                    break
        
        if not overlaps:
            selected.append(m)
            if len(selected) >= max_clips:
                break
    
    # Sort by time for final output
    selected.sort(key=lambda m: m["start_time"])
    return selected


def generate_title(text: str) -> str:
    """Generate a catchy short title from the clip text."""
    # Take first meaningful sentence
    sentences = re.split(r'[.!?]', text)
    first = sentences[0].strip() if sentences else text[:50]
    
    # Truncate to ~50 chars
    if len(first) > 60:
        words = first.split()
        title = ""
        for w in words:
            if len(title) + len(w) + 1 > 55:
                break
            title += (" " if title else "") + w
        first = title + "..."
    
    return first


def main():
    print(f"[{time.strftime('%H:%M:%S')}] Loading transcript...")
    data = load_transcript()
    segments = data["segments"]
    total_duration = data["duration_seconds"]
    
    print(f"  {len(segments)} segments, {data['total_words']} words, {total_duration:.0f}s ({total_duration/60:.0f} min)")
    
    # Build text windows
    print(f"[{time.strftime('%H:%M:%S')}] Building text windows...")
    windows = build_text_windows(segments, min_duration=12, max_duration=60, step_segments=1)
    print(f"  Generated {len(windows)} candidate windows")
    
    # Score each window
    print(f"[{time.strftime('%H:%M:%S')}] Scoring windows for viral potential...")
    scored = []
    for w in windows:
        score, breakdown = score_window(w)
        if score >= 25:  # Minimum threshold
            scored.append({
                "start_time": w["start_time"],
                "end_time": w["end_time"],
                "duration": w["duration"],
                "text": w["text"],
                "word_count": w["word_count"],
                "score": score,
                "score_breakdown": breakdown,
                "title": generate_title(w["text"]),
                "start_seg_idx": w["start_seg_idx"],
                "end_seg_idx": w["end_seg_idx"],
                "words": w["words"],
            })
    
    print(f"  {len(scored)} windows scored >= 25")
    
    # Deduplicate
    print(f"[{time.strftime('%H:%M:%S')}] Deduplicating overlapping clips...")
    final_moments = deduplicate_moments(scored, min_gap=30.0, max_clips=50)
    
    print(f"  Selected {len(final_moments)} unique viral moments")
    
    # Assign clip IDs
    for i, m in enumerate(final_moments):
        m["clip_id"] = f"clip_{i+1:03d}"
        m["filename"] = f"clip_{i+1:03d}.mp4"
        # Remove words from output to keep file smaller (they're in transcript)
        m.pop("words", None)
    
    # Summary
    result = {
        "source_file": data["source_file"],
        "podcast_duration_seconds": total_duration,
        "total_clips": len(final_moments),
        "avg_clip_duration": round(sum(m["duration"] for m in final_moments) / max(len(final_moments), 1), 1),
        "score_range": {
            "min": min(m["score"] for m in final_moments) if final_moments else 0,
            "max": max(m["score"] for m in final_moments) if final_moments else 0,
        },
        "clips": final_moments,
    }
    
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    
    print(f"\n[{time.strftime('%H:%M:%S')}] DONE! Viral moments saved to {OUTPUT_PATH}")
    print(f"\nTop 10 clips:")
    for m in sorted(final_moments, key=lambda x: x["score"], reverse=True)[:10]:
        ts = f"{int(m['start_time']//60)}:{int(m['start_time']%60):02d}"
        print(f"  [{m['clip_id']}] Score={m['score']} @{ts} ({m['duration']:.0f}s): {m['title'][:70]}")

if __name__ == "__main__":
    main()
