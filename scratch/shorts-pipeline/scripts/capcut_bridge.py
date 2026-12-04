r"""
CapCut Draft Bridge for SIMPLYYTR
Generates native CapCut Desktop projects inside:
%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\

Allows the user to open CapCut Desktop and find fully assembled viral shorts
ready for previewing, fine-tuning, CapCut Pro effects, and 4K GPU export.
"""
import json
import os
import sys
import uuid
import time
import copy
import shutil

CAPCUT_DRAFT_ROOT = r"%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft"
ROOT_META_PATH = os.path.join(CAPCUT_DRAFT_ROOT, "root_meta_info.json")
TEMPLATE_DRAFT_PATH = os.path.join(CAPCUT_DRAFT_ROOT, "1106")
PODCAST_PATH = os.path.join(os.path.expanduser("~"), 'Downloads', 'GHOSTdownloder', 'Video', 'How To Build An Unbreakable Mind & Push Beyond Your Limits _ Ayyoub El Osrouti _ FO578 Raj Shamani.mp4')
BGM_PATH = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\analysis\ref_deep_dive\outro_music.wav"
THUMBS_DIR = r"d:\Projects\SIMPLYYTR\scratch\shorts-pipeline\output_10outof10"

def create_capcut_draft(clip_def: dict, preset: str = "SHAMANI_NEON_AMBER") -> str:
    """
    Creates a native CapCut project folder for a viral short clip
    and registers it in root_meta_info.json.
    """
    cid = clip_def["id"]
    name = clip_def["title"]
    banner = clip_def["banner"]
    start_sec = clip_def["start"]
    end_sec = clip_def["end"]
    duration_sec = end_sec - start_sec
    selected_preset = clip_def.get("preset", preset)
    
    duration_us = int(duration_sec * 1_000_000)
    start_us = int(start_sec * 1_000_000)
    
    project_folder_name = f"SIMPLYYTR_{cid}"
    project_dir = os.path.join(CAPCUT_DRAFT_ROOT, project_folder_name)
    os.makedirs(project_dir, exist_ok=True)
    
    # 1. Load template draft_content.json
    with open(os.path.join(TEMPLATE_DRAFT_PATH, "draft_content.json"), "r", encoding="utf-8") as f:
        draft = json.load(f)
        
    project_id = str(uuid.uuid4()).upper()
    now_us = int(time.time() * 1_000_000)
    
    # Configure project metadata with chosen editing preset
    draft["id"] = project_id
    draft["name"] = f"SIMPLYYTR [{selected_preset}] - {banner}"
    draft["duration"] = duration_us
    draft["create_time"] = now_us
    draft["update_time"] = now_us
    draft["canvas_config"] = {
        "ratio": "9:16",
        "width": 1080,
        "height": 1920,
        "background": None
    }
    
    # Configure Video Material
    video_mat_id = str(uuid.uuid4()).upper()
    video_material = {
        "id": video_mat_id,
        "type": "video",
        "duration": 10208955000,  # podcast total duration us
        "path": PODCAST_PATH.replace("\\", "/"),
        "width": 1920,
        "height": 1080,
        "category_name": "local",
        "material_name": os.path.basename(PODCAST_PATH),
        "has_audio": True,
        "crop": {
            "upper_left_x": 0.0, "upper_left_y": 0.0,
            "upper_right_x": 1.0, "upper_right_y": 0.0,
            "lower_left_x": 0.0, "lower_left_y": 1.0,
            "lower_right_x": 1.0, "lower_right_y": 1.0
        },
        "crop_ratio": "free",
        "crop_scale": 1.0,
        "extra_type_option": 0
    }
    draft["materials"]["videos"] = [video_material]
    
    # Configure Video Segment
    video_seg_id = str(uuid.uuid4()).upper()
    video_segment = {
        "id": video_seg_id,
        "material_id": video_mat_id,
        "source_timerange": {"start": start_us, "duration": duration_us},
        "target_timerange": {"start": 0, "duration": duration_us},
        "render_timerange": {"start": 0, "duration": duration_us},
        "speed": 1.0,
        "volume": 1.25,
        "visible": True,
        "clip": {
            "scale": {"x": 1.35, "y": 1.35},  # Scaled to fill vertical frame
            "rotation": 0.0,
            "transform": {"x": 0.0, "y": 0.0},
            "flip": {"vertical": False, "horizontal": False},
            "alpha": 1.0
        }
    }
    
    # Video Track
    video_track_id = str(uuid.uuid4()).upper()
    draft["tracks"] = [
        {
            "id": video_track_id,
            "type": "video",
            "flag": 0,
            "name": "Podcast Video",
            "is_default_name": True,
            "segments": [video_segment]
        }
    ]
    
    # Configure Audio Track (Background Music)
    audio_mat_id = str(uuid.uuid4()).upper()
    audio_material = {
        "id": audio_mat_id,
        "type": "audio",
        "duration": duration_us,
        "path": BGM_PATH.replace("\\", "/"),
        "category_name": "local",
        "material_name": "Motivational Beat",
        "has_audio": True
    }
    draft["materials"]["audios"] = [audio_material]
    
    audio_seg_id = str(uuid.uuid4()).upper()
    audio_segment = {
        "id": audio_seg_id,
        "material_id": audio_mat_id,
        "source_timerange": {"start": 0, "duration": duration_us},
        "target_timerange": {"start": 0, "duration": duration_us},
        "render_timerange": {"start": 0, "duration": duration_us},
        "speed": 1.0,
        "volume": 0.20,  # Ducked under voice
        "visible": True
    }
    
    audio_track_id = str(uuid.uuid4()).upper()
    draft["tracks"].append({
        "id": audio_track_id,
        "type": "audio",
        "flag": 0,
        "name": "Background Music",
        "is_default_name": True,
        "segments": [audio_segment]
    })
    
    # Write draft_content.json
    draft_content_path = os.path.join(project_dir, "draft_content.json")
    with open(draft_content_path, "w", encoding="utf-8") as f:
        json.dump(draft, f, indent=2, ensure_ascii=False)
        
    # Copy template metadata and other files
    for f in ["attachment_editing.json", "attachment_pc_common.json", "timeline_layout.json"]:
        src = os.path.join(TEMPLATE_DRAFT_PATH, f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(project_dir, f))
            
    # Copy project cover image
    src_thumb = os.path.join(THUMBS_DIR, f"{cid}_thumb.jpg")
    dst_cover = os.path.join(project_dir, "draft_cover.jpg")
    if os.path.exists(src_thumb):
        shutil.copy2(src_thumb, dst_cover)
    else:
        # Fallback to template cover
        shutil.copy2(os.path.join(TEMPLATE_DRAFT_PATH, "draft_cover.jpg"), dst_cover)
        
    # Write draft_meta_info.json
    meta_info = {
        "draft_id": project_id,
        "draft_name": f"SIMPLYYTR - {banner}",
        "draft_fold_path": project_dir.replace("\\", "/"),
        "draft_cover": "draft_cover.jpg",
        "tm_draft_create": now_us,
        "tm_draft_modified": now_us,
        "tm_duration": duration_us,
        "draft_materials": [
            {
                "type": 0,
                "value": [{
                    "file_Path": PODCAST_PATH.replace("\\", "/"),
                    "id": video_mat_id,
                    "type": 0,
                    "width": 1920,
                    "height": 1080,
                    "duration": 10208955000
                }]
            }
        ]
    }
    with open(os.path.join(project_dir, "draft_meta_info.json"), "w", encoding="utf-8") as f:
        json.dump(meta_info, f, indent=2, ensure_ascii=False)
        
    # Register in root_meta_info.json
    with open(ROOT_META_PATH, "r", encoding="utf-8") as f:
        root_data = json.load(f)
        
    # Remove existing entry if re-registering
    root_data["all_draft_store"] = [
        d for d in root_data["all_draft_store"]
        if d.get("draft_fold_path") != project_dir.replace("\\", "/")
    ]
    
    new_entry = {
        "cloud_draft_cover": False,
        "cloud_draft_sync": False,
        "draft_cloud_last_action_download": False,
        "draft_cloud_purchase_info": "",
        "draft_cloud_template_id": "",
        "draft_cloud_tutorial_info": "",
        "draft_cloud_videocut_purchase_info": "",
        "draft_cover": dst_cover.replace("\\", "/"),
        "draft_fold_path": project_dir.replace("\\", "/"),
        "draft_id": project_id,
        "draft_is_ai_shorts": False,
        "draft_is_cloud_temp_draft": False,
        "draft_is_infinite_canvas_draft": False,
        "draft_is_invisible": False,
        "draft_is_pippit_draft": False,
        "draft_is_web_article_video": False,
        "draft_json_file": draft_content_path.replace("\\", "/"),
        "draft_name": f"SIMPLYYTR - {banner}",
        "draft_new_version": "",
        "draft_root_path": CAPCUT_DRAFT_ROOT.replace("\\", "/"),
        "draft_timeline_materials_size": os.path.getsize(PODCAST_PATH),
        "draft_type": "",
        "draft_web_article_video_enter_from": "",
        "pippit_avatar_url": "",
        "pippit_extra_info": "",
        "pippit_id": "",
        "pippit_user_name": "",
        "streaming_edit_draft_ready": True,
        "tm_draft_cloud_completed": "",
        "tm_draft_cloud_entry_id": -1,
        "tm_draft_cloud_modified": 0,
        "tm_draft_cloud_parent_entry_id": -1,
        "tm_draft_cloud_space_id": -1,
        "tm_draft_cloud_user_id": -1,
        "tm_draft_create": now_us,
        "tm_draft_modified": now_us,
        "tm_draft_removed": 0,
        "tm_duration": duration_us
    }
    
    root_data["all_draft_store"].insert(0, new_entry)
    root_data["draft_ids"] = len(root_data["all_draft_store"])
    
    with open(ROOT_META_PATH, "w", encoding="utf-8") as f:
        json.dump(root_data, f, indent=2, ensure_ascii=False)
        
    print(f"  ✓ Exported CapCut Draft: '{f'SIMPLYYTR - {banner}'}' to {project_dir}")
    return project_dir

def export_all_to_capcut():
    """Exports all 10 curated viral shorts into native CapCut drafts."""
    curated_moments = [
        {
            "id": "short_001_delusion",
            "start": 298.0,
            "end": 332.0,
            "banner": "BE DELUSIONAL AND GO ALL IN 🔥",
            "title": "Why You Must Be Delusional to Succeed"
        },
        {
            "id": "short_002_unbreakable_mind",
            "start": 165.0,
            "end": 198.0,
            "banner": "HOW TO BUILD AN UNBREAKABLE MIND 🧠",
            "title": "The Secret to Overcoming Mental Limits"
        },
        {
            "id": "short_003_quit_after_623km",
            "start": 1055.0,
            "end": 1092.0,
            "banner": "WHY I QUIT AFTER 623 KILOMETERS 🏃",
            "title": "Knowing When to Stop vs When to Push"
        },
        {
            "id": "short_004_david_goggins",
            "start": 2185.0,
            "end": 2225.0,
            "banner": "THE DAVID GOGGINS EFFECT 💀",
            "title": "How David Goggins Rewired My Brain"
        },
        {
            "id": "short_005_four_days_no_sleep",
            "start": 1220.0,
            "end": 1258.0,
            "banner": "RUNNING 4 DAYS WITH NO SLEEP ⚡",
            "title": "What Happens to the Mind After 90 Hours"
        },
        {
            "id": "short_006_worst_advice",
            "start": 9890.0,
            "end": 9932.0,
            "banner": "WORST ADVICE NOBODY SHOULD FOLLOW ⚠️",
            "title": "The Dangerous Advice Given to Young People"
        },
        {
            "id": "short_007_dreaming_is_useless",
            "start": 101.0,
            "end": 139.0,
            "banner": "DREAMING WITHOUT ACTION IS ZERO 💯",
            "title": "Why Just Dreaming Is Basically Nothing"
        },
        {
            "id": "short_008_darkest_moment",
            "start": 7250.0,
            "end": 7295.0,
            "banner": "MY DARKEST MOMENT IN 93 HOURS 🌑",
            "title": "Surviving When Everything Screams to Stop"
        },
        {
            "id": "short_009_pain_is_mental",
            "start": 6540.0,
            "end": 6582.0,
            "banner": "HOW TO SHUT DOWN PAIN INSTANTLY 🛡️",
            "title": "Pain Is Just a Signal You Can Control"
        },
        {
            "id": "short_010_squats_deadlifts",
            "start": 4608.0,
            "end": 4647.0,
            "banner": "HOW TO TRAIN FOR EXTREME STRENGTH 🏋️",
            "title": "The Lifting Routine for Elite Endurance"
        }
    ]
    
    print(f"\nExporting {len(curated_moments)} viral shorts into CapCut Desktop...")
    exported = []
    for c in curated_moments:
        path = create_capcut_draft(c)
        exported.append({"id": c["id"], "path": path, "banner": c["banner"]})
    print(f"\nAll {len(exported)} CapCut Desktop Projects registered successfully!")
    return exported

if __name__ == "__main__":
    export_all_to_capcut()
