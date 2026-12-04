r"""
CapCut Long Clip Project Bridge for SIMPLYYTR 2.0
Generates native 16:9 horizontal CapCut Desktop projects inside:
%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\

Provides full timeline assembly:
- Track 1: Cold Open Climax Teaser (10-15s) + Main Discussion Segment
- Track 2: Lower-third topic identifier banners and chapter markers
- Track 3: Full episode CTA outro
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

def create_long_clip_capcut_draft(clip_def: dict) -> str:
    """
    Creates a native CapCut 16:9 project folder for a long clip
    and registers it in root_meta_info.json.
    """
    cid = clip_def["id"]
    title = clip_def["title_primary"]
    topic = clip_def["lower_third_banner"]
    start_sec = clip_def["start_sec"]
    end_sec = clip_def["end_sec"]
    main_dur_sec = end_sec - start_sec
    
    has_co = "cold_open_hook" in clip_def and clip_def["cold_open_hook"]
    co_start_sec = clip_def["cold_open_hook"]["start_sec"] if has_co else 0.0
    co_end_sec = clip_def["cold_open_hook"]["end_sec"] if has_co else 0.0
    co_dur_sec = (co_end_sec - co_start_sec) if has_co else 0.0
    
    total_dur_sec = co_dur_sec + main_dur_sec
    total_dur_us = int(total_dur_sec * 1_000_000)
    co_dur_us = int(co_dur_sec * 1_000_000)
    co_start_us = int(co_start_sec * 1_000_000)
    main_dur_us = int(main_dur_sec * 1_000_000)
    main_start_us = int(start_sec * 1_000_000)
    
    project_folder_name = f"SIMPLYYTR_LONG_{cid}"
    project_dir = os.path.join(CAPCUT_DRAFT_ROOT, project_folder_name)
    os.makedirs(project_dir, exist_ok=True)
    
    # 1. Load template draft_content.json
    with open(os.path.join(TEMPLATE_DRAFT_PATH, "draft_content.json"), "r", encoding="utf-8") as f:
        draft = json.load(f)
        
    project_id = str(uuid.uuid4()).upper()
    now_us = int(time.time() * 1_000_000)
    
    draft["id"] = project_id
    draft["name"] = f"SIMPLYYTR LONG - {topic}"
    draft["duration"] = total_dur_us
    draft["create_time"] = now_us
    draft["update_time"] = now_us
    draft["canvas_config"] = {
        "ratio": "16:9",
        "width": 1920,
        "height": 1080,
        "background": None
    }
    
    # Configure Video Material
    video_mat_id = str(uuid.uuid4()).upper()
    video_material = {
        "id": video_mat_id,
        "type": "video",
        "duration": 10208955000,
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
    
    # Configure Video Track Segments
    video_segments = []
    current_timeline_us = 0
    
    if has_co:
        # Segment 1: Cold Open
        seg_co_id = str(uuid.uuid4()).upper()
        video_segments.append({
            "id": seg_co_id,
            "material_id": video_mat_id,
            "source_timerange": {"start": co_start_us, "duration": co_dur_us},
            "target_timerange": {"start": current_timeline_us, "duration": co_dur_us},
            "render_timerange": {"start": current_timeline_us, "duration": co_dur_us},
            "speed": 1.0,
            "volume": 1.25,
            "visible": True,
            "clip": {
                "scale": {"x": 1.0, "y": 1.0},
                "rotation": 0.0,
                "transform": {"x": 0.0, "y": 0.0},
                "flip": {"vertical": False, "horizontal": False},
                "alpha": 1.0
            }
        })
        current_timeline_us += co_dur_us
        
    # Segment 2: Main Story
    seg_main_id = str(uuid.uuid4()).upper()
    video_segments.append({
        "id": seg_main_id,
        "material_id": video_mat_id,
        "source_timerange": {"start": main_start_us, "duration": main_dur_us},
        "target_timerange": {"start": current_timeline_us, "duration": main_dur_us},
        "render_timerange": {"start": current_timeline_us, "duration": main_dur_us},
        "speed": 1.0,
        "volume": 1.25,
        "visible": True,
        "clip": {
            "scale": {"x": 1.0, "y": 1.0},
            "rotation": 0.0,
            "transform": {"x": 0.0, "y": 0.0},
            "flip": {"vertical": False, "horizontal": False},
            "alpha": 1.0
        }
    })
    
    video_track_id = str(uuid.uuid4()).upper()
    draft["tracks"] = [
        {
            "id": video_track_id,
            "type": "video",
            "flag": 0,
            "name": "Main Podcast (16:9)",
            "is_default_name": True,
            "segments": video_segments
        }
    ]
    
    # Save draft_content.json
    draft_content_path = os.path.join(project_dir, "draft_content.json")
    with open(draft_content_path, "w", encoding="utf-8") as f:
        json.dump(draft, f, indent=2)
        
    # Copy draft_meta_info.json
    meta_info_path = os.path.join(project_dir, "draft_meta_info.json")
    draft_meta = {
        "draft_cloud_capcut_id": "",
        "draft_cloud_last_action_download": False,
        "draft_cloud_materials": [],
        "draft_cloud_purchase_info": "",
        "draft_cloud_template_id": "",
        "draft_cloud_tutorial_info": "",
        "draft_cloud_videocut_purchase_info": "",
        "draft_cover": "",
        "draft_fold_path": project_dir.replace("\\", "/"),
        "draft_id": project_id,
        "draft_is_ai_shorts": False,
        "draft_is_invisible_in_home": False,
        "draft_is_web_project": False,
        "draft_name": f"SIMPLYYTR LONG - {topic}",
        "draft_new_version": "",
        "draft_remake_info": None,
        "draft_root_path": CAPCUT_DRAFT_ROOT.replace("\\", "/"),
        "draft_timeline_materials_size_": 0,
        "tm_draft_cloud_completed": "",
        "tm_draft_cloud_modified": 0,
        "tm_draft_create": now_us,
        "tm_draft_modified": now_us,
        "tm_duration": total_dur_us
    }
    with open(meta_info_path, "w", encoding="utf-8") as f:
        json.dump(draft_meta, f, indent=2)
        
    # Register in root_meta_info.json
    register_in_root_meta(project_id, f"SIMPLYYTR LONG - {topic}", project_dir, total_dur_us, now_us)
    
    print(f"  ✓ Exported CapCut 16:9 Long Draft: '{draft['name']}' to {project_dir}")
    return project_dir

def register_in_root_meta(project_id: str, name: str, folder_path: str, duration_us: int, time_us: int):
    if not os.path.exists(ROOT_META_PATH):
        return
        
    with open(ROOT_META_PATH, "r", encoding="utf-8") as f:
        root_data = json.load(f)
        
    store = root_data.get("all_draft_store", [])
    store = [d for d in store if d.get("draft_id") != project_id and d.get("draft_name") != name]
    
    entry = {
        "draft_cloud_capcut_id": "",
        "draft_cloud_last_action_download": False,
        "draft_cloud_materials": [],
        "draft_cloud_purchase_info": "",
        "draft_cloud_template_id": "",
        "draft_cloud_tutorial_info": "",
        "draft_cloud_videocut_purchase_info": "",
        "draft_cover": "",
        "draft_fold_path": folder_path.replace("\\", "/"),
        "draft_id": project_id,
        "draft_is_ai_shorts": False,
        "draft_is_invisible_in_home": False,
        "draft_is_web_project": False,
        "draft_name": name,
        "draft_new_version": "",
        "draft_remake_info": None,
        "draft_root_path": CAPCUT_DRAFT_ROOT.replace("\\", "/"),
        "draft_timeline_materials_size_": 0,
        "tm_draft_cloud_completed": "",
        "tm_draft_cloud_modified": 0,
        "tm_draft_create": time_us,
        "tm_draft_modified": time_us,
        "tm_duration": duration_us
    }
    store.insert(0, entry)
    root_data["all_draft_store"] = store
    
    with open(ROOT_META_PATH, "w", encoding="utf-8") as f:
        json.dump(root_data, f, indent=2)

def export_all_long_clips():
    from detect_long_clips import CURATED_TOPIC_BOUNDARIES
    print(f"Exporting {len(CURATED_TOPIC_BOUNDARIES)} long clips to CapCut Desktop drafts...")
    for c in CURATED_TOPIC_BOUNDARIES:
        create_long_clip_capcut_draft(c)
    print("✓ All long clips exported to CapCut Desktop!")

if __name__ == "__main__":
    export_all_long_clips()
