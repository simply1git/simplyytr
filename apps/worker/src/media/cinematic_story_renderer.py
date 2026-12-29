#!/usr/bin/env python3
"""
SIMPLYYTR 4.0 — Top 1% Cinematic Documentary Short Renderer (1080x1920 @ 30fps)
Composites 5 photorealistic 9:16 documentary scenes with smooth Ken Burns camera motion,
crossfade transitions, subtle cinematic vignette, bold word-highlighted documentary captions,
studio voiceover narration, and ducked dark-thriller underscore music.
"""

import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
FPS = 30
GEN_DIR = Path("/working_dir/c_ed5f77884b7fbb35/user_uploaded_files/ttl=63d/tool_generated")
VO_PATH = GEN_DIR / "gold_vault_vo.wav"
MUSIC_PATH = GEN_DIR / "the_pendulums_reach.mp4"
OUT_PATH = Path("/working_dir/c_ed5f77884b7fbb35/artifacts/file_generation/ttl=63d/output/hidden_gold_vault_top1_short.mp4")

SCENES = [
    (0.0, 9.5, GEN_DIR / "watermarked_img_5089746414153834729.png", "zoom_in", "80 FEET UNDER MANHATTAN"),
    (9.5, 19.0, GEN_DIR / "watermarked_img_13979575360700744399.png", "pan_right", "90-TON STEEL CYLINDER"),
    (19.0, 29.0, GEN_DIR / "watermarked_img_8158703114097749977.png", "zoom_out", "6,000+ METRIC TONS OF GOLD"),
    (29.0, 39.5, GEN_DIR / "watermarked_img_2273861069527814672.png", "zoom_in", "28-POUND SOLID GOLD BARS"),
    (39.5, 50.0, GEN_DIR / "watermarked_img_16067052571896058441.png", "zoom_in", "WATCH FULL DOCUMENTARY BELOW"),
]

# Tightly paced 3-5 word documentary caption beats synced across 48.3s voiceover
CAPTIONS = [
    (0.0, 3.2, ["Eighty", "feet", "beneath", "Manhattan"]),
    (3.2, 6.4, ["sits", "the", "most", "guarded", "room", "on", "Earth."]),
    (6.4, 9.6, ["No", "key.", "No", "hinge."]),
    (9.6, 13.8, ["Just", "a", "90-TON", "steel", "cylinder"]),
    (13.8, 17.8, ["rotating", "shut", "into", "an", "airtight", "seal."]),
    (17.8, 22.0, ["Inside?", "Over", "6,000", "metric", "tons"]),
    (22.0, 25.5, ["of", "pure", "gold", "stacked", "10", "feet", "high"]),
    (25.5, 29.0, ["for", "more", "than", "30", "countries."]),
    (29.0, 33.2, ["Workers", "wear", "magnesium", "shoe", "covers"]),
    (33.2, 37.6, ["so", "one", "dropped", "bar", "won't", "shatter", "their", "foot."]),
    (37.6, 40.6, ["And", "the", "wildest", "part?"]),
    (40.6, 44.0, ["Not", "one", "ounce", "belongs", "to", "the", "bank."]),
    (44.0, 49.0, ["Watch", "the", "full", "documentary", "below."]),
]


def load_font(size: int):
    for p in [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


FONT_CAP = load_font(68)
FONT_CAP_ACT = load_font(74)
FONT_BADGE = load_font(30)


def get_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def prepare_scene_image(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGB")
    # Overscale to 1240x2204 so Ken Burns zoom/pan stays razor-sharp at 1080x1920
    target_w, target_h = 1240, 2204
    scale = max(target_w / im.width, target_h / im.height)
    resized = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    x0 = (resized.width - target_w) // 2
    y0 = (resized.height - target_h) // 2
    return resized.crop((x0, y0, x0 + target_w, y0 + target_h))


def ken_burns_crop(base: Image.Image, motion: str, prog: float) -> Image.Image:
    bw, bh = base.size
    if motion == "zoom_in":
        scale = 1.0 + 0.12 * prog
        cw, ch = int(bw / scale), int(bh / scale)
        x0 = (bw - cw) // 2
        y0 = (bh - ch) // 2
    elif motion == "zoom_out":
        scale = 1.12 - 0.12 * prog
        cw, ch = int(bw / scale), int(bh / scale)
        x0 = (bw - cw) // 2
        y0 = (bh - ch) // 2
    else:  # pan_right
        cw, ch = int(bw * 0.90), int(bh * 0.90)
        x0 = int((bw - cw) * prog)
        y0 = (bh - ch) // 2
    return base.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.BILINEAR)


def build_bottom_scrim() -> Image.Image:
    """Subtle cinematic dark gradient at top & bottom for razor-sharp caption legibility."""
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(scrim)
    for y in range(0, 260):
        alpha = int(140 * (1 - y / 260))
        draw.line([(0, y), (W, y)], fill=(0, 0, 0, alpha))
    for y in range(H - 680, H):
        alpha = int(200 * ((y - (H - 680)) / 680))
        draw.line([(0, y), (W, y)], fill=(0, 0, 0, alpha))
    return scrim


def draw_captions(draw: ImageDraw.ImageDraw, words: list[str], active_idx: int):
    # Clean 2-line wrap in lower-middle safe zone (y ~ 1420)
    lines = []
    curr = []
    curr_w = 0
    for i, w in enumerate(words):
        f = FONT_CAP_ACT if i == active_idx else FONT_CAP
        bw = draw.textbbox((0, 0), w + " ", font=f)[2]
        if curr and curr_w + bw > W - 120:
            lines.append(curr)
            curr = [(i, w)]
            curr_w = bw
        else:
            curr.append((i, w))
            curr_w += bw
    if curr:
        lines.append(curr)

    line_h = 92
    start_y = 1430 - (len(lines) * line_h) // 2
    for row_i, row in enumerate(lines):
        total_w = 0
        metrics = []
        for i, w in row:
            f = FONT_CAP_ACT if i == active_idx else FONT_CAP
            bw = draw.textbbox((0, 0), w, font=f)[2]
            metrics.append((i, w, f, bw))
            total_w += bw + 20
        total_w -= 20
        x = (W - total_w) // 2
        y = start_y + row_i * line_h
        for i, w, f, bw in metrics:
            is_act = i == active_idx
            fill = (255, 215, 0) if is_act else (255, 255, 255)
            y_off = -4 if is_act else 0
            # Thick crisp stroke + shadow for broadcast legibility
            draw.text(
                (x, y + y_off),
                w,
                font=f,
                fill=fill,
                stroke_width=6,
                stroke_fill=(0, 0, 0),
            )
            x += bw + 20


def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    vo_dur = get_duration(VO_PATH)
    total_dur = vo_dur + 0.5
    total_frames = int(math.ceil(total_dur * FPS))

    loaded_scenes = [(s, e, prepare_scene_image(p), m, badge) for (s, e, p, m, badge) in SCENES]
    scrim = build_bottom_scrim()

    # Mix narrator VO (-14 LUFS) + thriller music starting at 24s (ticking clock + deep bass) ducked at 0.16
    filter_complex = (
        "[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[vo];"
        f"[2:a]atrim=start=24:duration={total_dur:.2f},asetpts=PTS-STARTPTS,volume=0.16,"
        f"afade=t=in:st=0:d=1.2,afade=t=out:st={max(1.0, total_dur - 2.0):.2f}:d=2.0[bg];"
        "[vo][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]"
    )

    cmd = [
        "ffmpeg",
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}",
        "-r", str(FPS),
        "-i", "-",
        "-i", str(VO_PATH),
        "-i", str(MUSIC_PATH),
        "-filter_complex", filter_complex,
        "-map", "0:v",
        "-map", "[aout]",
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "19",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "192k",
        "-movflags", "+faststart",
        "-shortest",
        str(OUT_PATH),
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    xfade = 0.55
    for f_idx in range(total_frames):
        t = f_idx / FPS
        # Find active scene
        cur_idx = 0
        for idx, (s, e, _, _, _) in enumerate(loaded_scenes):
            if s <= t < e:
                cur_idx = idx
                break
            if t >= e:
                cur_idx = idx

        s0, e0, im0, m0, badge0 = loaded_scenes[cur_idx]
        p0 = max(0.0, min(1.0, (t - s0) / max(0.1, e0 - s0)))
        frame_img = ken_burns_crop(im0, m0, p0)

        # Smooth crossfade into next scene
        if cur_idx + 1 < len(loaded_scenes) and (e0 - t) < xfade:
            s1, e1, im1, m1, _ = loaded_scenes[cur_idx + 1]
            alpha = max(0.0, min(1.0, 1.0 - (e0 - t) / xfade))
            next_img = ken_burns_crop(im1, m1, 0.0)
            frame_img = Image.blend(frame_img, next_img, alpha)

        # Apply subtle gradient scrim
        frame_rgba = Image.alpha_composite(frame_img.convert("RGBA"), scrim)
        draw = ImageDraw.Draw(frame_rgba)

        # Minimalist documentary location/stat pill at top
        bw = draw.textbbox((0, 0), badge0, font=FONT_BADGE)[2]
        px0 = (W - bw) // 2 - 28
        px1 = (W + bw) // 2 + 28
        draw.rounded_rectangle([px0, 96, px1, 154], radius=999, fill=(0, 0, 0, 170), outline=(255, 215, 0, 210), width=2)
        draw.text(((W - bw) // 2, 108), badge0, font=FONT_BADGE, fill=(255, 224, 102))

        # Subtle gold progress bar along top edge
        prog_total = min(1.0, f_idx / max(1, total_frames - 1))
        draw.rectangle([0, 0, int(W * prog_total), 8], fill=(255, 215, 0, 230))

        # Word-highlighted documentary captions
        for c_start, c_end, words in CAPTIONS:
            if c_start <= t < c_end:
                rel = (t - c_start) / max(0.01, c_end - c_start)
                act = min(len(words) - 1, int(rel * len(words)))
                draw_captions(draw, words, act)
                break

        proc.stdin.write(frame_rgba.convert("RGB").tobytes())

    proc.stdin.close()
    err = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"FFmpeg failed ({rc}): {err}")

    print(f"Rendered {OUT_PATH} ({OUT_PATH.stat().st_size} bytes, {total_dur:.2f}s, {total_frames} frames)")


if __name__ == "__main__":
    main()
