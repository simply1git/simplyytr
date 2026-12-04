#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — Automated High-CTR YouTube Metadata & Growth Packaging Suite
Generates production-grade publishing packages for YouTube Shorts and 16:9 Long-Form Videos:
1. 5 High-CTR Title Variations (Curiosity Gap, High-Stakes Question, Contrarian Hook, Framework/Numbers, Punchy Viral)
2. SEO-Optimized Description with Clickable Timestamp Chapters
3. 20 High-Ranking Search Tags & Trending Hashtag Cloud
4. Cross-Platform Social Distribution (Twitter/X Hook Thread, LinkedIn Post, YouTube Community Poll)
5. Thumbnail Visual Direction & Text Overlay Recommendation
"""

import os
import sys
import json
import re
from typing import Dict, List, Optional

def generate_youtube_package(
    title: str,
    guest_name: str,
    guest_role: str,
    topic: str,
    duration_sec: float,
    key_takeaways: Optional[List[str]] = None,
    chapters: Optional[List[Dict[str, any]]] = None,
    is_short: bool = False,
    host_name: str = "Creator",
    host_handle: str = "@creator",
    show_name: str = "Podcast Studio",
    destination_channel: Optional[str] = None,
) -> Dict:
    """
    Generates a complete, creator-agnostic YouTube packaging suite tailored for
    high CTR and maximum organic retention across any host or podcast show.
    """
    clean_title = title.strip()
    clean_guest = guest_name.strip()
    clean_host = (host_name or "Creator").strip()
    clean_handle = (host_handle or "@creator").strip()
    if not clean_handle.startswith("@"):
        clean_handle = f"@{clean_handle}"
    clean_show = (show_name or clean_host).strip()
    show_slug = re.sub(r"[^a-zA-Z0-9]+", "", clean_show.lower()) or "podcast"
    host_slug = re.sub(r"[^a-zA-Z0-9]+", "", clean_host.lower()) or "creator"
    guest_slug = re.sub(r"[^a-zA-Z0-9]+", "", clean_guest.lower()) or "guest"
    dest_tag = destination_channel or clean_handle

    # 1. Generate 5 Psychology-Backed Proven High-CTR Title Formulas
    # Inspired by @jaketrinder Reliability & Choice Psychology (Demand Stacking, Mechanism->Outcome Bridge, Shift Urgency)
    clean_topic = re.sub(r"\s+", " ", (topic or clean_title).strip()).strip()
    noun_topic = re.sub(
        r"^(how to\s+(?:build|make|create|get|win|master|stop|avoid)\s+|how to\s+|why\s+(?:you must|most people|nobody)\s+|why\s+|the truth about\s+|inside\s+)",
        "",
        clean_topic,
        flags=re.IGNORECASE,
    ).strip(" :|-") or clean_topic
    noun_topic = re.sub(r"^(an?|the)\s+", "", noun_topic, flags=re.IGNORECASE).strip() or noun_topic
    topic_words = noun_topic.split()
    short_topic = " ".join(topic_words[:5]) if len(topic_words) <= 6 else " ".join(topic_words[:4])

    _stop = {
        "about", "their", "there", "which", "would", "these", "those", "could", "should",
        "where", "being", "having", "build", "building", "making", "create", "start",
        "learn", "stop", "never", "always", "every", "thing", "things", "people",
    }
    _mech_cands = [
        w for w in re.sub(r"[^a-zA-Z0-9\s]", "", f"{clean_topic} {clean_title}").split()
        if len(w) > 4 and w.lower() not in _stop and w.lower() != short_topic.split()[0].lower()
    ]
    mechanism_focus = _mech_cands[-1] if _mech_cands else "Deep Strategy"
    bridge_outcome = "True Mastery" if mechanism_focus.lower() in short_topic.lower() else short_topic

    if is_short:
        titles = [
            f"The New Rules of {short_topic} | {clean_guest} on {clean_show}",
            f"If You Don't Understand {mechanism_focus}, You Don't Understand {bridge_outcome}",
            f"{clean_guest}: The Hard Truth Nobody Talks About ({clean_handle})",
            f"{clean_title[:56]} | {clean_guest} #shorts",
            f"Brutally Honest Advice About {short_topic} | {clean_show} Clips"
        ]
        title_psychology = [
            {"formula": "The New Rules of [Topic]", "trigger": "Shift / Urgency", "awareness_level": "Problem-Aware"},
            {"formula": "If You Don't Understand X, You Don't Understand Y", "trigger": "Mechanism → Outcome Bridge", "awareness_level": "Solution-Aware"},
            {"formula": "Unspoken Contrarian Truth", "trigger": "Novelty / Curiosity Gap", "awareness_level": "In-Market"},
            {"formula": "Direct Statement + Authority", "trigger": "Authority Stacking", "awareness_level": "Broad-to-Core"},
            {"formula": "Brutally Honest Advice", "trigger": "High-Trust Clarity", "awareness_level": "Core Buyer"},
        ]
    else:
        titles = [
            f"{clean_guest}'s {short_topic} Playbook ({clean_show} Full Breakdown)",
            f"The New Rules of {short_topic} | {clean_guest} & {clean_host}",
            f"If You Don't Understand {mechanism_focus}, You Don't Understand {bridge_outcome} | {clean_guest}",
            f"Why Most People Fail Right Before Their Breakthrough | {clean_guest}",
            f"Brutally Honest Advice About {short_topic} | {clean_host} & {clean_guest}"
        ]
        title_psychology = [
            {"formula": "[Authority]'s [Topic] Playbook", "trigger": "Authority Demand-Stacking", "awareness_level": "In-Market + Broad"},
            {"formula": "The New Rules of [Topic]", "trigger": "Shift / FOMO Urgency", "awareness_level": "Solution-Aware"},
            {"formula": "If You Don't Understand X, You Don't Understand Y", "trigger": "Mechanism → Outcome Bridge", "awareness_level": "Solution-Aware"},
            {"formula": "Hidden Bottleneck Expose", "trigger": "Pain & Curiosity Gap", "awareness_level": "Problem-Aware"},
            {"formula": "Brutally Honest Advice About [Topic]", "trigger": "Raw Trust & Authenticity", "awareness_level": "Core Viewer"},
        ]

    # 2. Generate Chapters if not provided (always chronological & strictly within duration_sec)
    if not chapters:
        def _fmt_ch(sec_val: float) -> str:
            sec_i = max(0, int(round(sec_val)))
            return f"{sec_i // 60}:{sec_i % 60:02d}"

        if is_short:
            safe_d = max(12.0, float(duration_sec or 30.0))
            chapters = [
                {"timestamp": "0:00", "title": "The Opening Hook"},
                {"timestamp": _fmt_ch(safe_d * 0.28), "title": f"{clean_guest}'s Core Insight"},
                {"timestamp": _fmt_ch(safe_d * 0.60), "title": "Actionable Breakdown"},
                {"timestamp": _fmt_ch(safe_d * 0.85), "title": "Final Takeaway"}
            ]
        else:
            safe_d = max(60.0, float(duration_sec or 180.0))
            chapters = [
                {"timestamp": "0:00", "title": "Preview Highlight & Opening Hook"},
                {"timestamp": _fmt_ch(min(18.0, safe_d * 0.12)), "title": f"Introducing {clean_guest} ({guest_role})"},
                {"timestamp": _fmt_ch(safe_d * 0.30), "title": "Setting the Context"},
                {"timestamp": _fmt_ch(safe_d * 0.52), "title": f"Core Breakdown: {topic}"},
                {"timestamp": _fmt_ch(safe_d * 0.74), "title": "Psychological & Practical Shift"},
                {"timestamp": _fmt_ch(safe_d * 0.90), "title": "Key Takeaways & Wrap-Up"}
            ]

    # 3. Generate Description
    chapters_str = "\n".join([f"⏱️ {c['timestamp']} - {c['title']}" for c in chapters])

    takeaways = key_takeaways or [
        f"How {clean_guest} approaches {topic} under high-stakes pressure.",
        "Why conventional wisdom creates hidden bottlenecks in long-term growth.",
        "Practical frameworks for execution, resilience, and clear decision making."
    ]
    takeaways_str = "\n".join([f"• {t}" for t in takeaways])

    if is_short:
        description = f"""In this clip from {clean_show} ({clean_handle}), {clean_guest} breaks down {clean_title}.

{chapters_str}

🎯 Publishing Channel: {dest_tag}
🔔 Subscribe to {clean_show} for more clips and conversations!

#shorts #podcast #{host_slug} #{show_slug} #{guest_slug} #mindset #insights #creatorclips
"""
    else:
        description = f"""In this conversation on {clean_show}, {clean_host} sits down with {clean_guest} ({guest_role}) to explore {topic}.

📌 WHAT YOU WILL LEARN:
{takeaways_str}

⏱️ CHAPTERS & TIMESTAMPS:
{chapters_str}

━━━━━━━━━━━━━━━━━━━━━━━━━━
⭐ GUEST: {clean_guest} — {guest_role}
🎙️ HOST: {clean_host} ({clean_show} • {clean_handle})
📺 CHANNEL: {dest_tag}
━━━━━━━━━━━━━━━━━━━━━━━━━━
🔔 Subscribe to {clean_show} for weekly deep-dive conversations and masterclasses!

#{host_slug} #{show_slug} #{guest_slug} #podcast #masterclass #mindset #strategy #insights
"""

    # 4. Search Tags & Hashtags
    tags = [
        clean_host.lower(),
        clean_show.lower(),
        f"{clean_show.lower()} with {clean_host.lower()}",
        clean_guest.lower(),
        topic.lower()[:40],
        "podcast clips",
        "best podcast moments",
        "mindset",
        "discipline",
        "high performance",
        "long form podcast",
        "viral shorts" if is_short else "broadcast masterclass",
        "self improvement",
        "interviews",
    ]

    hashtags = [
        "#shorts" if is_short else "#masterclass",
        "#podcast",
        f"#{host_slug}",
        f"#{show_slug}",
        f"#{guest_slug}",
        "#mindset",
        "#insights",
        "#discipline",
    ]

    # 5. Social Media Cross-Posting Pack
    social_pack = {
        "twitter_thread": [
            f"1/5 🧵 New breakdown with {clean_guest} on {clean_show} ({clean_handle}):\n\n\"{clean_title}\"\n\nHere are the standout takeaways 👇",
            f"2/5 Core insight on {topic}:\n\nMost people look for tactical shortcuts before fixing how they think about the problem.",
            f"3/5 Why {clean_guest} emphasizes consistency and deliberate execution over surface-level hype.",
            f"4/5 Watch the full clip on {dest_tag}:\n👉 [YOUTUBE LINK]",
            f"5/5 Follow {clean_handle} for daily highlights from {clean_show}."
        ],
        "linkedin_post": f"""Key takeaway from our {clean_show} conversation with {clean_guest} ({guest_role}):

Topic: {topic}

1. Clarity beats velocity when you're moving in the wrong direction.
2. Long-term execution is built on repeatable systems, not brief motivation.
3. Studying people ahead of you works best as inspiration—never anxious comparison.

Published to {dest_tag}. What perspective resonated with you most?

#{show_slug} #PodcastClips #Leadership #Strategy #Mindset""",
        "community_poll": {
            "question": f"Which insight from {clean_guest} on {clean_show} hit hardest?",
            "options": [
                "Rethinking conventional advice",
                "Building long-term mental resilience",
                "Separating signal from social comparison",
                "Executing the daily fundamentals"
            ]
        }
    }

    # 6. High-Converting 3x A/B/C Thumbnail Test Concepts & Glance Test (@jaketrinder + DOAC Pattern)
    headline_words = re.sub(r"[^a-zA-Z0-9\s]", "", clean_title).upper().split()
    _bad_b = {"THE", "FROM", "INTO", "HOW", "WHY", "FOR", "WITH", "AND", "THIS", "WHAT", "THAT", "YOUR"}
    variant_b_focus = next((w for w in headline_words if len(w) > 2 and w not in _bad_b), "MISTAKES")
    thumb_headline = " ".join(headline_words[:3]) or "THE HARD TRUTH"
    thumbnail_concept = {
        "headline_text": thumb_headline,
        "sub_text": clean_guest.upper(),
        "text_color": "#FFE500 (High-Contrast Gold)",
        "accent_color": "#00F0FF (Brand Accent)",
        "subject_expression": f"Strong eye contact from {clean_guest}, intense studio framing",
        "layout_style": f"High-contrast portrait for {dest_tag} with crisp 3-word hook"
    }

    thumbnail_ab_variants = [
        {
            "variant": "A",
            "archetype": "Red/Black/White Authority Contrast (@jaketrinder / DOAC Pattern)",
            "headline": thumb_headline,
            "visual_spec": f"Strict 3-element rule: (1) Moody dark/solid #FF0000 red backdrop, (2) Bold 2–4 word white text inside #FF0000 contrast block, (3) High-authority close-up of {clean_guest}",
            "psychology_note": "Proven 3-color palette (#FF0000, #000000, #FFFFFF) + <=5 words passes mobile <1s Glance Test cleanly."
        },
        {
            "variant": "B",
            "archetype": "Cropped KPI Proof / Diagram Flowchart Gap",
            "headline": f"STOP {variant_b_focus}",
            "visual_spec": f"50/50 split: Left cropped single oversized proof card / 3-step flowchart arrow vs Right clear expression of {clean_guest} (never cluttered desktop screenshot)",
            "psychology_note": "Visual process/transformation opens an irresistible curiosity loop compelling viewer to read the narrow title."
        },
        {
            "variant": "C",
            "archetype": "Stage / Unfiltered Proof Frame",
            "headline": "UNFILTERED PROOF",
            "visual_spec": f"Authentic candid frame of {clean_guest} mid-conviction with clean speech/quote callout or minimal unedited badge ('NO CUTS')",
            "psychology_note": "Triggers anti-clickbait trust with high-agency founders and serious learners."
        }
    ]

    glance_test = {
        "who_its_for": f"Listeners seeking real breakthroughs on {short_topic} from {clean_guest}",
        "what_they_get": takeaways[0] if takeaways else f"Actionable truth on {short_topic}",
        "why_remarkable": f"Backed by {clean_guest}'s lived track record ({guest_role})",
        "curiosity_bridge": "Thumbnail creates visual intrigue; Title narrows to the exact viewer & promises the answer."
    }

    # 7. Reliability Engineering: 4 P's Opening Hook & Title Truth Tree Acceptance Criteria
    hook_4ps = {
        "promise": f"Deliver immediate clarity on '{clean_title}' without intro fluff",
        "proof": f"{clean_guest} ({guest_role}) shares firsthand real-world stakes & mechanism",
        "plan": f"Break down {len(chapters)} structured milestones ({chapters[0]['timestamp']} to final insight)",
        "persona": f"Built specifically for high-agency listeners trying to master {short_topic}",
        "time_to_value_rule": "Jump straight to strongest claim/tension within first 3 seconds — zero cold-open filler"
    }

    title_truth_tree = {
        "title_promise": titles[0],
        "acceptance_criteria": [
            f"Opening 5 seconds directly confirm the premise of '{short_topic}' (Promise)",
            f"First 30 seconds ground claims with concrete proof/experience from {clean_guest} (Proof)",
            "Every visual edit clarifies, proves, or advances the viewer's understanding (Zero decoration fluff)",
            "Tone and polish match viewer expectation set by thumbnail (Authenticity Alignment)"
        ]
    }

    conversion_next_step = {
        "cta_type": "Value-First Continuation (Zero Persuasion Friction)",
        "next_step": f"Watch the full {clean_show} masterclass or save this checklist to apply {short_topic} today."
    }

    # 8. YouTube Algorithm Prediction Blueprint (@beyondnikhill huHFNReVll8 Step 1-4 + t=807s Reaction Model + Pool/Search/Suggested)
    raw_pool_terms = re.sub(r"[^a-zA-Z0-9\s]", "", f"{clean_guest} {short_topic} {mechanism_focus} {clean_title}").split()
    pool_keywords: List[str] = []
    seen_kw = set()
    for term in raw_pool_terms:
        low = term.lower()
        if len(low) >= 3 and low not in _stop and low not in seen_kw:
            seen_kw.add(low)
            pool_keywords.append(term)
        if len(pool_keywords) >= 8:
            break

    dur_num = float(duration_sec or 0.0)
    if is_short or (0 < dur_num < 62):
        time_budget_slot = "Short Loop (<60s) — Mobile Fast-Feed & Replay Slot"
        suggestion_chain_target = f"Shorts Feed + Vertical Continuation Loop under {dest_tag}"
    elif dur_num < 1200:
        time_budget_slot = "<20m 'I Have Time' Budget Slot (Evening Session Friendly)"
        suggestion_chain_target = f"Suggested sidebar under 10–25m {short_topic} episodes"
    else:
        time_budget_slot = "Deep-Dive Next-Token Match (>20m Full Session)"
        suggestion_chain_target = f"Suggestion Tab right rail under active long-form {short_topic} videos"

    algorithm_prediction_blueprint = {
        "pool_indexing_keywords": pool_keywords,
        "reaction_model_807s": {
            "will_click_potential_ctr": f"High-contrast 3-element thumbnail + specific '{short_topic}' premise designed for consistent Mon-Fri Potential CTR.",
            "expected_watch_time_per_impression": f"First 3s directly confirm '{clean_title}' without intro filler so CTR clicks convert into deep watch minutes per impression.",
            "will_like_satisfaction": f"End on value-first takeaway + pinned discussion prompt on {mechanism_focus} to drive likes, saves & high-signal comments.",
            "recency_and_time_budget_fit": time_budget_slot,
        },
        "search_ranking_pillars": {
            "relevance_alignment": f"Align Title, Description, Chapters & first 15s spoken audio around '{short_topic}' and '{mechanism_focus}' for clean Pool indexing.",
            "channel_history_discipline": f"Publish exclusively to focused channel '{dest_tag}' to compound Topical Authority in Search without niche mixing.",
            "low_supply_keyword_wedge": f"Target low-competition entity query: '{clean_guest} {mechanism_focus}' to rank #1 on emerging search demand.",
        },
        "suggestion_next_token_strategy": suggestion_chain_target,
        "exploration_and_recalibration_note": (
            "Step 4 (Learn & Adjust): Judge performance beyond day 1 — if viewer satisfaction & watch time beat YouTube's initial prediction inside Exploration Slots, distribution can expand 30–365 days post-upload."
        ),
    }

    return {
        "titles": titles,
        "title_psychology": title_psychology,
        "description": description.strip(),
        "chapters": chapters,
        "tags": tags,
        "hashtags": hashtags,
        "social_pack": social_pack,
        "thumbnail_concept": thumbnail_concept,
        "thumbnail_ab_variants": thumbnail_ab_variants,
        "glance_test": glance_test,
        "hook_4ps": hook_4ps,
        "title_truth_tree": title_truth_tree,
        "conversion_next_step": conversion_next_step,
        "algorithm_prediction_blueprint": algorithm_prediction_blueprint,
        "reference_frameworks": [
            "YouTube War Map & Live VPH Outlier Gate (DFS >= 3.0x)",
            "Step 2 Reaction Model @ t=807s (Potential CTR × Expected Watch Time/Impression)",
            "Reliability Series-System (4 P's Hook + Title Truth Tree)",
            "Choice Psychology (DOAC A/B/C Glance Test)",
            "Pool Indexing, Channel History Authority & Step 4 Recalibration"
        ]
    }

def main():
    package = generate_youtube_package(
        title="Why You Must Never Compare Yourself",
        guest_name="Ayyoub El Osrouti",
        guest_role="World Record Ultra Marathon Runner",
        topic="How to Build an Unbreakable Mind",
        duration_sec=420.0,
        is_short=False
    )
    
    print("\n=======================================================")
    print("SIMPLYYTR 2.1 — AUTOMATED YOUTUBE PACKAGING SUITE")
    print("=======================================================")
    print("\n[HIGH-CTR TITLE CANDIDATES]:")
    for i, t in enumerate(package["titles"], 1):
        print(f"  {i}. {t}")
        
    print("\n[CHAPTERS GENERATED]:")
    for c in package["chapters"]:
        print(f"  • {c['timestamp']} - {c['title']}")
        
    print("\n[SEARCH TAGS (Top 10)]:")
    print("  " + ", ".join(package["tags"][:10]))
    
    print("\n[THUMBNAIL BRIEF]:")
    print(f"  Text Overlay: {package['thumbnail_concept']['headline_text']}")
    print(f"  Colors: {package['thumbnail_concept']['text_color']}")
    print(f"  Visual Tone: {package['thumbnail_concept']['subject_expression']}")

if __name__ == "__main__":
    main()
