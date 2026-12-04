import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import { exec, spawn, execFileSync } from "child_process";
import { prisma } from "../../lib/utils";
import { isR2Configured, uploadLocalFileToR2 } from "../../lib/r2Storage";

export const dynamic = "force-dynamic";

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "scratch", "shorts-pipeline"))) return cwd;
  const up2 = path.resolve(cwd, "..", "..");
  if (fs.existsSync(path.join(up2, "scratch", "shorts-pipeline"))) return up2;
  return up2;
}

const REPO_ROOT = resolveRepoRoot();
const PIPELINE_DIR = path.join(REPO_ROOT, "scratch", "shorts-pipeline");
const CATALOG_PATH = path.join(PIPELINE_DIR, "episodes_catalog.json");
const PROFILES_PATH = path.join(PIPELINE_DIR, "channel_profiles.json");
const STATUS_PATH = path.join(PIPELINE_DIR, "ingestion_status.json");
const DEFAULT_LONG_CLIPS_DIR = path.join(PIPELINE_DIR, "output", "long_clips");

function getPythonExe(): string {
  if (process.env.PYTHON_BIN?.trim() && fs.existsSync(process.env.PYTHON_BIN.trim())) {
    return process.env.PYTHON_BIN.trim();
  }
  const candidates = [
    "/opt/venv/bin/python",
    path.resolve(REPO_ROOT, "scratch", "test_kokoro_venv", "bin", "python"),
    path.resolve(REPO_ROOT, "scratch", "test_kokoro_venv", "Scripts", "python.exe"),
  ];
  if (process.platform === "win32") {
    const localPy = path.join(os.homedir(), "AppData", "Local", "Programs", "Python", "Python312", "python.exe");
    candidates.push(localPy);
  }
  for (const cand of candidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return process.platform === "win32" ? "python" : "python3";
}

function resolveCreatorForEpisode(ep: any, channels: any[]): any | null {
  if (!ep || !Array.isArray(channels) || channels.length === 0) return null;
  if (ep.channel_id) {
    const direct = channels.find((c: any) => c.id === ep.channel_id);
    if (direct) return direct;
  }
  const hostLower = String(ep.host || ep.title || "").toLowerCase();
  if (!hostLower) return null;
  return (
    channels.find((c: any) => {
      const n = String(c.name || "").toLowerCase();
      const h = String(c.host_name || "").toLowerCase();
      const s = String(c.show_title || "").toLowerCase();
      return (n && hostLower.includes(n)) || (h && hostLower.includes(h)) || (s && hostLower.includes(s));
    }) || null
  );
}

function formatClockMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function buildOpeningQuote(cues: any[], fallback?: string): string {
  const words = cues
    .slice(0, 10)
    .map((c: any) => String(c?.text || c?.word || "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (words.length >= 6) {
    return words.length > 68 ? `${words.slice(0, 65).trim()}...` : words;
  }
  return fallback ? String(fallback).slice(0, 65) : "";
}

function loadIngestionStatus() {
  if (fs.existsSync(STATUS_PATH)) {
    try {
      const data = JSON.parse(fs.readFileSync(STATUS_PATH, "utf-8"));
      if (data.timestamp && Date.now() / 1000 - data.timestamp > 1800) {
        data.active = false;
      }
      return data;
    } catch { }
  }
  return { active: false, stage: "IDLE", progress: 0, message: "Standby" };
}
const DEFAULT_SHORTS_DIR = path.join(PIPELINE_DIR, "output_10outof10");
const WIN_USER_HOME = os.homedir();
const CAPCUT_EXE = process.env.CAPCUT_EXE?.trim() || (
  process.platform === "win32"
    ? path.join(WIN_USER_HOME, "AppData", "Local", "CapCut", "Apps", "9.5.0.4050", "CapCut.exe")
    : ""
);
const CAPCUT_DRAFTS_ROOT = process.env.CAPCUT_DRAFTS_ROOT?.trim() || (
  process.platform === "win32"
    ? path.join(WIN_USER_HOME, "AppData", "Local", "CapCut", "User Data", "Projects", "com.lveditor.draft")
    : ""
);

const DEFAULT_SEARCH_DIRS = [
  ...(process.env.MEDIA_SEARCH_DIRS ? process.env.MEDIA_SEARCH_DIRS.split(path.delimiter).filter(Boolean) : []),
  path.join(PIPELINE_DIR, "downloads"),
  ...(process.platform === "win32"
    ? [path.join(WIN_USER_HOME, "Downloads", "GHOSTdownloder", "Video"), path.join(WIN_USER_HOME, "Downloads")]
    : []),
];

function loadChannelProfiles() {
  if (fs.existsSync(PROFILES_PATH)) {
    try {
      const data = JSON.parse(fs.readFileSync(PROFILES_PATH, "utf-8"));
      if (Array.isArray(data.channels)) {
        for (const ch of data.channels) {
          if (Array.isArray(ch.recent_videos)) {
            for (const v of ch.recent_videos) {
              if (v.id && (v.thumbnail?.includes("_custom_") || v.thumbnail?.includes("hq720.jpg"))) {
                v.thumbnail = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
              }
            }
          }
        }
      }
      return data;
    } catch { }
  }
  return { active_channel_id: "rajshamani", channels: [] };
}

function saveChannelProfiles(data: any) {
  try {
    fs.writeFileSync(PROFILES_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch { }
}

function getDiscoveredVideos() {
  const discovered: any[] = [];
  const seenPaths = new Set<string>();

  for (const sdir of DEFAULT_SEARCH_DIRS) {
    if (!fs.existsSync(sdir)) continue;
    try {
      const files = fs.readdirSync(sdir);
      for (const fname of files) {
        if (!fname.toLowerCase().endsWith(".mp4") && !fname.toLowerCase().endsWith(".mkv")) continue;
        const fpath = path.join(sdir, fname);
        if (seenPaths.has(fpath)) continue;
        seenPaths.add(fpath);

        try {
          const stat = fs.statSync(fpath);
          if (stat.size < 1024 * 1024) continue;
          const lower = fname.toLowerCase();
          const isCandidate =
            lower.includes("podcast") ||
            lower.includes("raj shamani") ||
            lower.includes("shamani") ||
            lower.includes("greene") ||
            lower.includes("limits") ||
            lower.includes("mind") ||
            lower.includes("clips") ||
            stat.size > 30 * 1024 * 1024;

          discovered.push({
            filename: fname,
            path: fpath,
            size_mb: +(stat.size / (1024 * 1024)).toFixed(2),
            is_candidate: isCandidate,
          });
        } catch { }
      }
    } catch { }
  }

  return discovered.sort((a, b) => (b.is_candidate ? 1 : 0) - (a.is_candidate ? 1 : 0));
}

function loadCatalog() {
  if (fs.existsSync(CATALOG_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"));
    } catch { }
  }
  return { active_episode_id: null, episodes: [] };
}

function loadTranscriptCues(dir: string, clipId: string) {
  const tPath = path.join(dir, `${clipId}_transcript.json`);
  if (fs.existsSync(tPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(tPath, "utf-8"));
      const rawCues = Array.isArray(data.cues) ? data.cues : [];
      const normalizedCues = rawCues.map((c: any) => {
        const cleanText = String(c?.text ?? c?.word ?? "").trim();
        return {
          ...c,
          text: cleanText,
          word: c?.word ?? cleanText,
        };
      });
      return { cues: normalizedCues, total_words: data.total_words || normalizedCues.length };
    } catch { }
  }
  return { cues: [], total_words: 0 };
}

function formatSrtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.min(999, Math.round((sec - Math.floor(sec)) * 1000));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedEpId = searchParams.get("episodeId");

    const catalog = loadCatalog();
    const episodes = catalog.episodes || [];
    const activeEpId = requestedEpId || catalog.active_episode_id || episodes[0]?.id;
    const activeEp = episodes.find((e: any) => e.id === activeEpId) || episodes[0] || {};

    const profilesData = loadChannelProfiles();
    const activeChannel = profilesData.channels.find((c: any) => c.id === profilesData.active_channel_id) || profilesData.channels[0] || null;
    const hostName = activeChannel?.host_name || activeChannel?.name || activeEp.host || "Creator";
    const showTitle = activeChannel?.show_title || activeChannel?.name || "Podcast Studio";
    const rawHostHandle = activeChannel?.handle || "@creator";
    const hostHandle = rawHostHandle.startsWith("@") ? rawHostHandle : `@${rawHostHandle}`;
    const shortsHandle = activeChannel?.shorts_channel?.handle || hostHandle;
    const clipsHandle = activeChannel?.clips_channel?.handle || hostHandle;
    const hostSlug = hostName.toLowerCase().replace(/[^a-z0-9]/g, "") || "creator";
    const showSlug = showTitle.toLowerCase().replace(/[^a-z0-9]/g, "") || "podcast";

    let longClipsRaw: any[] = [];
    let viralShortsRaw: any[] = [];
    let matrix: any = null;
    let capcutDraftsCount = 0;

    // Resolve directories for the active episode (never fall back to stale legacy manifests when empty)
    const dirs = activeEp.directories || {};
    const hasActiveEp = Boolean(activeEp && activeEp.id);
    const longClipsManifest = hasActiveEp ? (dirs.long_clips_manifest || path.join(PIPELINE_DIR, "analysis", "long_clips.json")) : "";
    const shortsManifest = hasActiveEp ? (dirs.shorts_manifest || path.join(PIPELINE_DIR, "output_10outof10", "manifest_10outof10.json")) : "";
    const matrixManifest = hasActiveEp ? (dirs.matrix_manifest || path.join(PIPELINE_DIR, "analysis", "publishing_distribution_matrix.json")) : "";
    const longClipsOutputDir = dirs.long_clips_output || path.join(PIPELINE_DIR, "output", "long_clips");
    const shortsOutputDir = dirs.shorts_output || path.join(PIPELINE_DIR, "output_10outof10");

    if (longClipsManifest && fs.existsSync(longClipsManifest)) {
      try {
        const data = JSON.parse(fs.readFileSync(longClipsManifest, "utf-8"));
        longClipsRaw = data.long_clips || [];
      } catch { }
    }

    if (shortsManifest && fs.existsSync(shortsManifest)) {
      try {
        const data = JSON.parse(fs.readFileSync(shortsManifest, "utf-8"));
        viralShortsRaw = data.shorts || [];
      } catch { }
    }

    if (matrixManifest && fs.existsSync(matrixManifest)) {
      try {
        matrix = JSON.parse(fs.readFileSync(matrixManifest, "utf-8"));
      } catch { }
    }

    // Check CapCut drafts
    const rootMetaPath = path.join(CAPCUT_DRAFTS_ROOT, "root_meta_info.json");
    if (fs.existsSync(rootMetaPath)) {
      try {
        const rootMeta = JSON.parse(fs.readFileSync(rootMetaPath, "utf-8"));
        const simplyDrafts = (rootMeta.all_draft_store || []).filter((d: any) =>
          (d.draft_name || "").includes("SIMPLYYTR")
        );
        capcutDraftsCount = simplyDrafts.length;
      } catch { }
    }

    // Matrix lookup maps
    const matrixLongMap = new Map();
    if (matrix?.long_clips_fleet) {
      for (const item of matrix.long_clips_fleet) {
        matrixLongMap.set(item.id, item);
      }
    }

    const matrixShortMap = new Map();
    if (matrix?.viral_shorts_fleet) {
      for (const item of matrix.viral_shorts_fleet) {
        matrixShortMap.set(item.id, item);
      }
    }

    // Enrich Long Clips
    const enrichedLongClips = longClipsRaw.map((clip: any) => {
      const mp4File = `${clip.id}.mp4`;
      const thumbFile = `${clip.id}_thumb.jpg`;
      const mp4Path = path.join(longClipsOutputDir, mp4File);
      const thumbPath = path.join(longClipsOutputDir, thumbFile);
      const isRendered = fs.existsSync(mp4Path);
      const hasThumb = fs.existsSync(thumbPath);

      let sizeMb = 0;
      if (isRendered) {
        try {
          sizeMb = +(fs.statSync(mp4Path).size / (1024 * 1024)).toFixed(2);
        } catch { }
      }

      const mData = matrixLongMap.get(clip.id) || {};
      const epParam = activeEp.id ? `&episodeId=${activeEp.id}` : "";
      const { cues: tCues, total_words: tWords } = loadTranscriptCues(longClipsOutputDir, clip.id);
      const srtPath = path.join(longClipsOutputDir, `${clip.id}.srt`);
      const assPath = path.join(longClipsOutputDir, `${clip.id}.ass`);
      const ytPkgPath = path.join(longClipsOutputDir, `${clip.id}.youtube_package.json`);
      let ytPkg: any = null;
      if (fs.existsSync(ytPkgPath)) {
        try {
          ytPkg = JSON.parse(fs.readFileSync(ytPkgPath, "utf-8"));
        } catch { }
      }

      return {
        ...clip,
        is_rendered: isRendered,
        has_thumbnail: hasThumb,
        size_mb: sizeMb,
        format: `16:9 Landscape (${activeChannel?.clips_channel?.name || "Broadcast Masterclass"})`,
        resolution: "1920x1080",
        fps: 24,
        audio_lufs: "-14.0 LUFS",
        codec: "H.264 / AAC",
        video_url: isRendered ? `/api/pipeline/podcast/media?type=long&file=${mp4File}${epParam}` : null,
        download_url: isRendered ? `/api/pipeline/podcast/media?type=long&file=${mp4File}&download=true${epParam}` : null,
        thumbnail_url: hasThumb ? `/api/pipeline/podcast/media?type=long&file=${thumbFile}${epParam}` : null,
        srt_url: fs.existsSync(srtPath) ? `/api/pipeline/podcast/media?type=long&file=${clip.id}.srt${epParam}&download=true` : null,
        ass_url: fs.existsSync(assPath) ? `/api/pipeline/podcast/media?type=long&file=${clip.id}.ass${epParam}&download=true` : null,
        transcript_cues: tCues,
        total_words: tWords,
        capcut_draft_name: `SIMPLYYTR_LONG_${clip.id}`,
        vrs_score: clip.vrs_score ?? 88,
        vrs_breakdown: clip.vrs_breakdown || { score: clip.vrs_score ?? 88, hook: 24, emotion: 23, quotability: 22, loop: 19 },
        title_variants: mData.title_variants || {
          title_primary: clip.title_primary,
          title_conversational: clip.title_conversational,
          title_curiosity: clip.title_curiosity,
        },
        title_formulas: ytPkg?.titles || [clip.title_primary, clip.title_conversational, clip.title_curiosity].filter(Boolean),
        chapters: ytPkg?.chapters || [],
        social_pack: ytPkg?.social_pack || null,
        thumbnail_concept: ytPkg?.thumbnail_concept || ytPkg?.thumbnail_direction || null,
        thumbnail_direction: ytPkg?.thumbnail_concept || ytPkg?.thumbnail_direction || null,
        youtube_package: ytPkg,
        titles: {
          title_a: ytPkg?.titles?.[0] || clip.title_primary,
          title_b: ytPkg?.titles?.[1] || clip.title_conversational || `${clip.topic} | ${activeEp.guest || "Guest"} on ${showTitle}`,
          title_c: ytPkg?.titles?.[2] || clip.title_curiosity || `Why ${clip.topic} Changes Everything (${hostName})`,
          title_d: ytPkg?.titles?.[3] || null,
          title_e: ytPkg?.titles?.[4] || null,
          ctr_a: 96,
          ctr_b: 94,
          ctr_c: 91,
          ctr_d: 89,
          ctr_e: 86
        },
        description: ytPkg?.description || mData.description || `Deep-dive breakdown on ${clip.topic} with ${activeEp.guest || "Guest"} hosted by ${hostName} on ${showTitle} (${clipsHandle}).\n\n#${hostSlug} #${showSlug} #masterclass`,
        tags: ytPkg?.tags || mData.tags || [hostName.toLowerCase(), showTitle.toLowerCase(), (activeEp.guest || "guest").toLowerCase(), "podcast clips", "masterclass"],
        pinned_comment: mData.pinned_comment || `What was your biggest takeaway from ${activeEp.guest || "this conversation"} on ${showTitle}? Comment below! 👇`
      };
    });

    // Default VRS scores lookup
    const vrsLookup: Record<string, { score: number; hook: number; emotion: number; quotability: number; loop: number }> = {
      short_001_delusion: { score: 74, hook: 21, emotion: 19, quotability: 18, loop: 16 },
      short_002_unbreakable_mind: { score: 82, hook: 23, emotion: 21, quotability: 20, loop: 18 },
      short_003_quit_after_623km: { score: 86, hook: 24, emotion: 22, quotability: 21, loop: 19 },
      short_004_david_goggins: { score: 88, hook: 25, emotion: 23, quotability: 22, loop: 18 },
      short_005_four_days_no_sleep: { score: 84, hook: 23, emotion: 22, quotability: 20, loop: 19 },
      short_006_worst_advice: { score: 79, hook: 22, emotion: 19, quotability: 21, loop: 17 },
      short_007_dreaming_is_useless: { score: 77, hook: 21, emotion: 19, quotability: 20, loop: 17 },
      short_008_darkest_moment: { score: 85, hook: 24, emotion: 24, quotability: 19, loop: 18 },
      short_009_pain_is_mental: { score: 81, hook: 22, emotion: 20, quotability: 21, loop: 18 },
      short_010_squats_deadlifts: { score: 73, hook: 19, emotion: 17, quotability: 19, loop: 18 },
    };

    // Enrich Viral Shorts
    const enrichedShorts = viralShortsRaw.map((short: any) => {
      const mp4File = `${short.id}.mp4`;
      const thumbFile = `${short.id}_thumb.jpg`;
      const mp4Path = path.join(shortsOutputDir, mp4File);
      const thumbPath = path.join(shortsOutputDir, thumbFile);
      const isRendered = fs.existsSync(mp4Path);
      const hasThumb = fs.existsSync(thumbPath);

      let sizeMb = 0;
      if (isRendered) {
        try {
          sizeMb = +(fs.statSync(mp4Path).size / (1024 * 1024)).toFixed(2);
        } catch {
          sizeMb = short.size_mb || 0;
        }
      } else {
        sizeMb = short.size_mb || 0;
      }

      const mData = matrixShortMap.get(short.id) || {};
      const vrs = short.vrs_breakdown || vrsLookup[short.id] || {
        score: short.vrs_score || 78,
        hook: 22,
        emotion: 20,
        quotability: 19,
        loop: 17
      };
      const epParam = activeEp.id ? `&episodeId=${activeEp.id}` : "";
      const { cues: tCues, total_words: tWords } = loadTranscriptCues(shortsOutputDir, short.id);
      const srtPath = path.join(shortsOutputDir, `${short.id}.srt`);
      const assPath = path.join(shortsOutputDir, `${short.id}.ass`);
      const splitFile = `${short.id}_split.mp4`;
      const splitPath = path.join(shortsOutputDir, splitFile);
      const hasSplit = fs.existsSync(splitPath);
      const ytPkgPath = path.join(shortsOutputDir, `${short.id}.youtube_package.json`);
      let ytPkg: any = null;
      if (fs.existsSync(ytPkgPath)) {
        try {
          ytPkg = JSON.parse(fs.readFileSync(ytPkgPath, "utf-8"));
        } catch { }
      }
      const startSec = Number(short.start ?? short.start_sec ?? 0);
      const endSec = Number(short.end ?? short.end_sec ?? (startSec + Number(short.duration || 0)));
      const openingQuote = buildOpeningQuote(tCues, short.hook || short.banner);
      const timecodeLabel = endSec > startSec ? `${formatClockMmSs(startSec)}–${formatClockMmSs(endSec)}` : "";

      return {
        ...short,
        is_rendered: isRendered,
        has_thumbnail: hasThumb,
        has_split: hasSplit,
        size_mb: sizeMb,
        opening_quote: openingQuote,
        timecode_label: timecodeLabel,
        format: `9:16 Vertical (${activeChannel?.shorts_channel?.name || showTitle} Short)`,
        resolution: "1080x1920",
        fps: 24,
        audio_lufs: "-14.0 LUFS",
        codec: "H.264 / AAC",
        video_url: isRendered ? `/api/pipeline/podcast/media?type=short&file=${mp4File}${epParam}` : null,
        split_video_url: hasSplit ? `/api/pipeline/podcast/media?type=short&file=${splitFile}${epParam}` : null,
        download_url: isRendered ? `/api/pipeline/podcast/media?type=short&file=${mp4File}&download=true${epParam}` : null,
        thumbnail_url: hasThumb ? `/api/pipeline/podcast/media?type=short&file=${thumbFile}${epParam}` : null,
        srt_url: fs.existsSync(srtPath) ? `/api/pipeline/podcast/media?type=short&file=${short.id}.srt${epParam}&download=true` : null,
        ass_url: fs.existsSync(assPath) ? `/api/pipeline/podcast/media?type=short&file=${short.id}.ass${epParam}&download=true` : null,
        transcript_cues: tCues,
        total_words: tWords,
        capcut_draft_name: `SIMPLYYTR_${short.id}`,
        vrs_score: vrs.score,
        vrs_breakdown: vrs,
        title_formulas: ytPkg?.titles || [
          `${short.title} | ${activeEp.guest || "Guest"} on ${showTitle} #shorts`,
          `The Brutal Truth About ${short.title} | Ft. ${shortsHandle} #shorts`,
          `${activeEp.guest || "Guest"} Reveals Reality (${hostHandle}) #shorts`
        ],
        chapters: ytPkg?.chapters || [],
        social_pack: ytPkg?.social_pack || null,
        thumbnail_concept: ytPkg?.thumbnail_concept || ytPkg?.thumbnail_direction || null,
        thumbnail_direction: ytPkg?.thumbnail_concept || ytPkg?.thumbnail_direction || null,
        youtube_package: ytPkg,
        titles: {
          title_a: ytPkg?.titles?.[0] || mData.titles?.title_a || `${short.title} | Ft. ${hostHandle} #shorts #${hostSlug}`,
          title_b: ytPkg?.titles?.[1] || mData.titles?.title_b || `Why Everyone Misses This On ${short.title} | ${showTitle} #shorts`,
          title_c: ytPkg?.titles?.[2] || mData.titles?.title_c || `${activeEp.guest || "Guest"}'s Hard Truth (${shortsHandle}) #shorts`,
          title_d: ytPkg?.titles?.[3] || null,
          title_e: ytPkg?.titles?.[4] || null,
          ctr_a: Math.min(97, vrs.score + 10),
          ctr_b: Math.min(94, vrs.score + 7),
          ctr_c: Math.min(91, vrs.score + 4),
          ctr_d: Math.min(89, vrs.score + 2),
          ctr_e: Math.min(87, vrs.score)
        },
        description: ytPkg?.description || mData.description || `${activeEp.guest || "Guest"} shares key insights with ${hostName} on ${showTitle} (${shortsHandle}).\n\n#shorts #${hostSlug} #${showSlug} #mindset`,
        tags: ytPkg?.tags || mData.tags || ["shorts", hostName.toLowerCase(), showTitle.toLowerCase(), (activeEp.guest || "guest").toLowerCase(), "podcast clips", "mindset"],
        pinned_comment: mData.pinned_comment || `Do you agree with ${activeEp.guest || "this perspective"} on ${showTitle}? Drop your thoughts below! 👇`
      };
    });

    const discoveredVideos = getDiscoveredVideos();
    const ingestionStatus = loadIngestionStatus();

    let dbAutoPublish = false;
    let connectedChannelName: string | null = null;
    let dbHasRefreshToken = false;
    try {
      const [sysSettings, ytChan] = await Promise.all([
        prisma.systemSettings.findUnique({ where: { id: 1 }, select: { autoPublishOnline: true } }),
        prisma.channel.findFirst({ where: { refreshToken: { not: null } }, orderBy: { updatedAt: "desc" }, select: { name: true } }),
      ]);
      dbAutoPublish = Boolean(sysSettings?.autoPublishOnline);
      if (ytChan) {
        dbHasRefreshToken = true;
        connectedChannelName = ytChan.name;
      }
    } catch { }

    const oauthClientConfigured = Boolean(process.env.YOUTUBE_CLIENT_ID?.trim() && process.env.YOUTUBE_CLIENT_SECRET?.trim());
    const oauthConfigured = Boolean(
      process.env.YOUTUBE_ACCESS_TOKEN?.trim() ||
      (oauthClientConfigured && (process.env.YOUTUBE_REFRESH_TOKEN?.trim() || dbHasRefreshToken))
    );

    return NextResponse.json({
      status: "success",
      data: {
        activeEpisodeId: activeEp.id,
        channelProfiles: profilesData,
        activeChannel,
        ingestionStatus,
        episodes: episodes.map((e: any) => ({
          id: e.id,
          title: e.title,
          guest: e.guest,
          host: e.host,
          channel_id: e.channel_id || resolveCreatorForEpisode(e, profilesData.channels)?.id,
          duration_formatted: e.duration_formatted,
          status: e.status,
          long_clips_count: e.long_clips_count || 0,
          viral_shorts_count: e.viral_shorts_count || 0
        })),
        discoveredVideos,
        podcastTitle: activeEp.title || "Selected Podcast Episode",
        guest: activeEp.guest || "Featured Guest",
        duration: activeEp.duration_formatted || "0m 00s",
        totalWords: activeEp.total_words || 0,
        totalCuratedClips: enrichedLongClips.length + enrichedShorts.length,
        readyToPublishCount: enrichedLongClips.filter((c: any) => c.is_rendered).length + enrichedShorts.filter((s: any) => s.is_rendered).length,
        capcutInstalled: Boolean(CAPCUT_EXE && fs.existsSync(CAPCUT_EXE)),
        capcutRegisteredDrafts: capcutDraftsCount,
        longClips: enrichedLongClips,
        viralShorts: enrichedShorts,
        matrix,
        learnedStyle: matrix?.learned_style || null,
        engineTelemetry: matrix?.engine_telemetry || {
          whisper_model: activeEp.whisper_model || "auto",
          detected_language: activeEp.detected_language || "auto",
          dynamic_zoom_enabled: Boolean(activeEp.dynamic_zoom_enabled ?? true),
        },
        youtubeAuth: {
          oauthConfigured,
          oauthClientConfigured,
          r2Configured: isR2Configured(),
          autoPublishOnline: dbAutoPublish,
          publishEndpoint: "/api/pipeline/publish",
          connectedChannelName,
        },
        availableSubtitlePresets: [
          { id: "SHAMANI_STUDIO_PRO", label: "🏆 Shamani Studio Pro", description: "Ambient blur bottom plate + unsharp clarity + neon electric green banner + radiant amber halo (10/10 Flagship)" },
          { id: "SHAMANI_NEON_AMBER", label: "🔥 Shamani Neon & Amber", description: "Electric lime neon banner + radiant amber keyword + skull climax" },
          { id: "HORMOZI_BEAST_POP", label: "⚡ Hormozi & Beast Pop", description: "1-2 word rapid kinetic bounce, 86pt Arial Black, neon yellow & spring green bursts" },
          { id: "ALI_ABDAAL_CLEAN", label: "☕ Ali Abdaal Minimalist", description: "Translucent dark pill box, elegant 56pt Segoe UI, chalk white + honey gold insights" },
          { id: "DOAC_CINEMATIC_DARK", label: "🎙️ DOAC Dramatic Serif", description: "68pt Georgia italic serif, platinum white + warm radiant copper/amber highlights" },
          { id: "VOX_DOCUMENTARY_ACCENT", label: "📰 Vox Documentary Dossier", description: "Highlighter marker boxes, tracked documentary header, journalistic dossier look" },
          { id: "KARAOKE_SWEEP_GRADIENT", label: "🌊 Progressive Gradient Wave", description: "Continuous centisecond \\k progressive sweep, cyan to sunset gold wave" },
          { id: "SHAMANI_AMBER_GLOW", label: "✨ Shamani Amber Glow", description: "Two-tier context line + warm golden glow" }
        ]
      }
    });
  } catch (error: any) {
    return NextResponse.json({ status: "error", message: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action } = body;

    // 1. Switch Active Episode (Bidirectional sync with Creator profile & style preset)
    if (action === "switch_episode") {
      const { episodeId } = body;
      const catalog = loadCatalog();
      const targetEp = (catalog.episodes || []).find((e: any) => e.id === episodeId);
      if (targetEp) {
        catalog.active_episode_id = episodeId;
        fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2), "utf-8");

        const profiles = loadChannelProfiles();
        const matchedCreator = resolveCreatorForEpisode(targetEp, profiles.channels || []);
        if (matchedCreator && profiles.active_channel_id !== matchedCreator.id) {
          profiles.active_channel_id = matchedCreator.id;
          saveChannelProfiles(profiles);
        }

        return NextResponse.json({
          status: "success",
          message: `Switched active episode to ${episodeId}`,
          activeChannel: matchedCreator || profiles.channels.find((c: any) => c.id === profiles.active_channel_id) || null,
        });
      }
      return NextResponse.json({ status: "error", message: "Episode not found" }, { status: 404 });
    }

    // 2. Set Active Channel / Creator Profile (Switches to that creator's episode if one exists)
    if (action === "set_channel") {
      const { channelId } = body;
      const profiles = loadChannelProfiles();
      const match = profiles.channels.find((c: any) => c.id === channelId);
      if (match) {
        profiles.active_channel_id = channelId;
        saveChannelProfiles(profiles);

        const catalog = loadCatalog();
        const eps = catalog.episodes || [];
        const currentEp = eps.find((e: any) => e.id === catalog.active_episode_id);
        const currentOwner = resolveCreatorForEpisode(currentEp, profiles.channels || []);
        let switchedEpisodeId: string | null = null;
        if (!currentEp || currentOwner?.id !== channelId) {
          const creatorEps = eps.filter((e: any) => resolveCreatorForEpisode(e, [match])?.id === channelId);
          if (creatorEps.length > 0) {
            const latest = creatorEps[creatorEps.length - 1];
            catalog.active_episode_id = latest.id;
            switchedEpisodeId = latest.id;
            fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2), "utf-8");
          }
        }

        return NextResponse.json({
          status: "success",
          message: `Switched active channel profile to ${match.name} (${match.handle})`,
          activeChannel: match,
          switchedEpisodeId,
        });
      }
      return NextResponse.json({ status: "error", message: "Channel profile not found" }, { status: 404 });
    }

    // 2b. Update Channel Branding & Brand Kit (Creator Metadata + Shorts & Clips Channels + Brand Colors)
    if (action === "update_channel_branding") {
      const { channelId, name, host_name, show_title, style_preset, style_label, brand_colors, shortsChannel, clipsChannel } = body;
      const profiles = loadChannelProfiles();
      const targetId = channelId || profiles.active_channel_id;
      const chan = profiles.channels.find((c: any) => c.id === targetId);
      if (chan) {
        if (name) chan.name = name;
        if (host_name) chan.host_name = host_name;
        if (show_title) chan.show_title = show_title;
        if (style_preset) chan.style_preset = style_preset;
        if (style_label) chan.style_label = style_label;
        if (brand_colors) {
          chan.brand_colors = {
            ...(chan.brand_colors || {}),
            ...brand_colors
          };
        }
        if (shortsChannel) {
          chan.shorts_channel = {
            ...(chan.shorts_channel || {}),
            ...shortsChannel
          };
        }
        if (clipsChannel) {
          chan.clips_channel = {
            ...(chan.clips_channel || {}),
            ...clipsChannel
          };
        }
        saveChannelProfiles(profiles);
        return NextResponse.json({
          status: "success",
          message: `Updated network kit for ${chan.name}: Shorts -> ${chan.shorts_channel?.name}, Clips -> ${chan.clips_channel?.name}`,
          channel: chan
        });
      }
      return NextResponse.json({ status: "error", message: "Channel not found" }, { status: 404 });
    }

    // 3. Add New Creator Profile (Auto-builds Dual-Channel Network + Collects Videos from Source Channel(s))
    if (action === "add_channel") {
      const { handle, stylePreset, customName, customShowTitle, customShortsName, customClipsName, extraSourceUrls } = body;
      if (!handle || typeof handle !== "string" || !handle.trim()) {
        return NextResponse.json({ status: "error", message: "Please enter a valid YouTube channel handle or URL" }, { status: 400 });
      }

      const cleanHandle = handle.trim();
      const scriptPath = path.resolve(PIPELINE_DIR, "scripts", "channel_fetcher.py");
      const pythonExe = getPythonExe();

      const fetchSingleSource = (targetUrlOrHandle: string) => {
        try {
          const output = execFileSync(pythonExe, [scriptPath, "--fetch-channel", targetUrlOrHandle.trim()], {
            timeout: 32000,
            encoding: "utf-8"
          });
          return JSON.parse(output);
        } catch {
          return { meta: null, videos: [] };
        }
      };

      try {
        const primaryParsed = fetchSingleSource(cleanHandle);
        const meta: any = primaryParsed.meta || {
          channel: customName?.trim() || cleanHandle.replace(/^@/, ""),
          handle: cleanHandle.startsWith("@") ? cleanHandle : `@${cleanHandle.replace(/[^a-zA-Z0-9_.-]/g, "")}`
        };
        let videos: any[] = Array.isArray(primaryParsed.videos) ? primaryParsed.videos : [];

        const resolvedName = customName?.trim() || meta.channel || cleanHandle.replace(/^@/, "");
        const resolvedShow = customShowTitle?.trim() || resolvedName;
        const resolvedHandle = (meta.handle || cleanHandle).startsWith("@")
          ? (meta.handle || cleanHandle)
          : `@${(meta.handle || cleanHandle).replace(/[^a-zA-Z0-9_.-]/g, "")}`;
        const baseHandleStem = (resolvedName || resolvedHandle).replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "") || "creator";
        const channelId = baseHandleStem.toLowerCase() || `chan_${Date.now()}`;
        const chosenPreset = stylePreset || "SHAMANI_STUDIO_PRO";

        const presetPaletteMap: Record<string, { primaryHighlight: string; bannerGlow: string; accent: string }> = {
          SHAMANI_STUDIO_PRO: { primaryHighlight: "#FFE500", bannerGlow: "#3CF540", accent: "#FF7700" },
          SHAMANI_NEON_AMBER: { primaryHighlight: "#FFE600", bannerGlow: "#74F549", accent: "#FF6000" },
          HORMOZI_BEAST_POP: { primaryHighlight: "#FFFF00", bannerGlow: "#00FF44", accent: "#FF8C00" },
          ALI_ABDAAL_CLEAN: { primaryHighlight: "#FFD166", bannerGlow: "#F8F9FA", accent: "#00F0FF" },
          DOAC_CINEMATIC_DARK: { primaryHighlight: "#E5A93C", bannerGlow: "#E5E7EB", accent: "#B45309" },
          VOX_DOCUMENTARY_ACCENT: { primaryHighlight: "#FFF04B", bannerGlow: "#EF4444", accent: "#F4F1EA" },
          KARAOKE_SWEEP_GRADIENT: { primaryHighlight: "#00E5FF", bannerGlow: "#FFAA00", accent: "#A855F7" }
        };

        const presetLabelMap: Record<string, string> = {
          SHAMANI_STUDIO_PRO: "Studio Pro (Neon Lime & Amber)",
          SHAMANI_NEON_AMBER: "Neon & Amber High-Energy",
          HORMOZI_BEAST_POP: "Hormozi / MrBeast (Kinetic Pop)",
          ALI_ABDAAL_CLEAN: "Minimalist Pill Rail",
          DOAC_CINEMATIC_DARK: "Dramatic Serif Cinematic",
          VOX_DOCUMENTARY_ACCENT: "Documentary Highlighter Dossier",
          KARAOKE_SWEEP_GRADIENT: "Modern Gradient Wave"
        };

        const primarySourceUrl = cleanHandle.startsWith("http") ? cleanHandle : `https://www.youtube.com/${resolvedHandle}`;
        const sourceChannels: any[] = [
          {
            id: `src_${channelId}_main`,
            name: `${resolvedName} (Primary Source)`,
            handle: resolvedHandle,
            url: primarySourceUrl,
            type: cleanHandle.includes("/shorts") ? "SHORTS" : cleanHandle.includes("list=") ? "PLAYLIST" : "MAIN",
            last_synced_at: new Date().toISOString(),
            video_count: videos.length
          }
        ];

        // Collect from any additional source channels specified during onboarding
        const extraList = Array.isArray(extraSourceUrls)
          ? extraSourceUrls
          : typeof extraSourceUrls === "string"
            ? extraSourceUrls.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
            : [];

        const seenIds = new Set(videos.map((v: any) => v.id));
        for (const extraTarget of extraList) {
          if (!extraTarget || extraTarget === cleanHandle) continue;
          const exParsed = fetchSingleSource(extraTarget);
          const exMeta = exParsed.meta || {};
          const exVids = Array.isArray(exParsed.videos) ? exParsed.videos : [];
          for (const v of exVids) {
            if (!seenIds.has(v.id)) {
              seenIds.add(v.id);
              videos.push(v);
            }
          }
          sourceChannels.push({
            id: `src_${Date.now()}_${sourceChannels.length}`,
            name: exMeta.channel || extraTarget,
            handle: exMeta.handle || extraTarget,
            url: extraTarget.startsWith("http") ? extraTarget : `https://www.youtube.com/${extraTarget.startsWith("@") ? extraTarget : `@${extraTarget}`}`,
            type: extraTarget.includes("/shorts") ? "SHORTS" : extraTarget.includes("list=") ? "PLAYLIST" : "CLIPS",
            last_synced_at: new Date().toISOString(),
            video_count: exVids.length
          });
        }

        const shortsName = customShortsName?.trim() || `${baseHandleStem}_shorts`;
        const clipsName = customClipsName?.trim() || `${baseHandleStem}_clips`;
        const wmPrefix = resolvedName.toUpperCase().slice(0, 18);

        const newChan = {
          id: channelId,
          name: resolvedName,
          host_name: resolvedName,
          show_title: resolvedShow,
          handle: resolvedHandle,
          url: primarySourceUrl,
          avatar_url: meta.avatar_url || null,
          followers: meta.followers || "Creator Network",
          style_preset: chosenPreset,
          style_label: presetLabelMap[chosenPreset] || "Custom Studio Style",
          target_shorts_duration: "30-60s",
          target_masterclass_duration: "5-15m",
          auto_create_on_publish: true,
          brand_colors: presetPaletteMap[chosenPreset] || presetPaletteMap.SHAMANI_STUDIO_PRO,
          shorts_channel: {
            name: shortsName,
            handle: `@${shortsName.replace(/^@/, "")}`,
            watermark: `${wmPrefix} // SHORTS`,
            preset: chosenPreset
          },
          clips_channel: {
            name: clipsName,
            handle: `@${clipsName.replace(/^@/, "")}`,
            watermark: `${wmPrefix} // CLIPS`,
            lower_third_prefix: `❙ ${wmPrefix} CLIPS`
          },
          source_channels: sourceChannels,
          recent_videos: videos
        };

        const profiles = loadChannelProfiles();
        const existingIdx = profiles.channels.findIndex((c: any) => c.id === channelId);
        if (existingIdx >= 0) {
          profiles.channels[existingIdx] = { ...profiles.channels[existingIdx], ...newChan };
        } else {
          profiles.channels.push(newChan);
        }
        profiles.active_channel_id = channelId;
        saveChannelProfiles(profiles);

        return NextResponse.json({
          status: "success",
          message: `Added creator "${newChan.name}" & collected ${videos.length} videos across ${sourceChannels.length} channel(s)!`,
          channel: newChan
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `Failed to add creator network: ${err.message}`
        }, { status: 500 });
      }
    }

    // 3b. Delete Creator Profile
    if (action === "delete_channel") {
      const { channelId } = body;
      const profiles = loadChannelProfiles();
      if (!channelId) {
        return NextResponse.json({ status: "error", message: "channelId is required" }, { status: 400 });
      }
      if ((profiles.channels || []).length <= 1) {
        return NextResponse.json({ status: "error", message: "Cannot delete the last creator profile. Add another creator first." }, { status: 400 });
      }
      const removed = profiles.channels.find((c: any) => c.id === channelId);
      if (!removed) {
        return NextResponse.json({ status: "error", message: "Creator profile not found" }, { status: 404 });
      }
      profiles.channels = profiles.channels.filter((c: any) => c.id !== channelId);
      if (profiles.active_channel_id === channelId) {
        profiles.active_channel_id = profiles.channels[0].id;
      }
      saveChannelProfiles(profiles);
      return NextResponse.json({
        status: "success",
        message: `Removed creator "${removed.name}"`,
        activeChannelId: profiles.active_channel_id
      });
    }

    // 3c. Add Source Channel to Collect Data From (per Creator)
    if (action === "add_source_channel") {
      const { channelId, handleOrUrl, channelType, label } = body;
      if (!handleOrUrl || typeof handleOrUrl !== "string" || !handleOrUrl.trim()) {
        return NextResponse.json({ status: "error", message: "Please provide a YouTube channel URL, handle, or playlist" }, { status: 400 });
      }
      const profiles = loadChannelProfiles();
      const targetChanId = channelId || profiles.active_channel_id;
      const chan = profiles.channels.find((c: any) => c.id === targetChanId);
      if (!chan) {
        return NextResponse.json({ status: "error", message: "Creator profile not found" }, { status: 404 });
      }

      const target = handleOrUrl.trim();
      const scriptPath = path.resolve(PIPELINE_DIR, "scripts", "channel_fetcher.py");
      const pythonExe = getPythonExe();
      let meta: any = null;
      let videos: any[] = [];
      try {
        const output = execFileSync(pythonExe, [scriptPath, "--fetch-channel", target], {
          timeout: 32000,
          encoding: "utf-8"
        });
        const parsed = JSON.parse(output);
        meta = parsed.meta || {};
        videos = parsed.videos || [];
      } catch { }

      const resolvedUrl = target.startsWith("http")
        ? target
        : `https://www.youtube.com/${target.startsWith("@") ? target : `@${target}`}`;
      const newSrc = {
        id: `src_${Date.now()}`,
        name: label?.trim() || meta?.channel || target,
        handle: meta?.handle || (target.startsWith("@") ? target : target.split("/").pop() || target),
        url: resolvedUrl,
        type: channelType || (target.includes("/shorts") ? "SHORTS" : target.includes("list=") ? "PLAYLIST" : "MAIN"),
        last_synced_at: new Date().toISOString(),
        video_count: videos.length
      };

      const existingSources = Array.isArray(chan.source_channels) ? chan.source_channels : [];
      if (!existingSources.some((s: any) => s.url === newSrc.url || s.handle === newSrc.handle)) {
        existingSources.push(newSrc);
      }
      chan.source_channels = existingSources;

      const existingVids = Array.isArray(chan.recent_videos) ? chan.recent_videos : [];
      const seen = new Set(existingVids.map((v: any) => v.id));
      let addedCount = 0;
      for (const v of videos) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          existingVids.unshift(v);
          addedCount++;
        }
      }
      chan.recent_videos = existingVids;
      saveChannelProfiles(profiles);

      return NextResponse.json({
        status: "success",
        message: `Connected source "${newSrc.name}" and collected ${videos.length} videos (${addedCount} new)!`,
        sourceChannel: newSrc,
        collectedCount: videos.length
      });
    }

    // 3d. Remove Source Channel
    if (action === "remove_source_channel") {
      const { channelId, sourceId } = body;
      const profiles = loadChannelProfiles();
      const targetChanId = channelId || profiles.active_channel_id;
      const chan = profiles.channels.find((c: any) => c.id === targetChanId);
      if (!chan) {
        return NextResponse.json({ status: "error", message: "Creator profile not found" }, { status: 404 });
      }
      chan.source_channels = (chan.source_channels || []).filter((s: any) => s.id !== sourceId);
      saveChannelProfiles(profiles);
      return NextResponse.json({
        status: "success",
        message: "Removed source channel from creator feed"
      });
    }

    // 3e. Collect / Refresh Latest Videos from Creator's Source Channels
    if (action === "collect_channel_data") {
      const { channelId, sourceId } = body;
      const profiles = loadChannelProfiles();
      const targetChanId = channelId || profiles.active_channel_id;
      const chan = profiles.channels.find((c: any) => c.id === targetChanId);
      if (!chan) {
        return NextResponse.json({ status: "error", message: "Creator profile not found" }, { status: 404 });
      }

      const sources: any[] =
        Array.isArray(chan.source_channels) && chan.source_channels.length > 0
          ? chan.source_channels
          : [{ id: `src_${chan.id}_main`, name: chan.name, handle: chan.handle, url: chan.url || chan.handle, type: "MAIN" }];

      const targets = sourceId ? sources.filter((s) => s.id === sourceId) : sources;
      const scriptPath = path.resolve(PIPELINE_DIR, "scripts", "channel_fetcher.py");
      const pythonExe = getPythonExe();

      const existingVids = Array.isArray(chan.recent_videos) ? chan.recent_videos : [];
      const mergedMap = new Map(existingVids.map((v: any) => [v.id, v]));
      let totalFetched = 0;

      for (const src of targets) {
        try {
          const output = execFileSync(pythonExe, [scriptPath, "--fetch-channel", src.url || src.handle], {
            timeout: 32000,
            encoding: "utf-8"
          });
          const parsed = JSON.parse(output);
          const vids = parsed.videos || [];
          src.last_synced_at = new Date().toISOString();
          src.video_count = vids.length;
          totalFetched += vids.length;
          if (!chan.avatar_url && parsed.meta?.avatar_url) {
            chan.avatar_url = parsed.meta.avatar_url;
          }
          for (const v of vids) {
            mergedMap.set(v.id, { ...(mergedMap.get(v.id) || {}), ...v });
          }
        } catch { }
      }

      chan.source_channels = sources;
      chan.recent_videos = Array.from(mergedMap.values());
      saveChannelProfiles(profiles);

      return NextResponse.json({
        status: "success",
        message: `Collected ${totalFetched} videos across ${targets.length} source channel(s) for ${chan.name}!`,
        totalVideos: chan.recent_videos.length
      });
    }

    // 3f. War Map Niche Scout (Jake Trinder DFS & Territory Demand Scouting)
    if (action === "scout_niche") {
      const { query, limit } = body;
      const q = (query || "").trim();
      if (!q) {
        return NextResponse.json({ status: "error", message: "Seed query is required for War Map scouting" }, { status: 400 });
      }
      try {
        const scriptPath = path.resolve(PIPELINE_DIR, "scripts", "channel_fetcher.py");
        const pythonExe = getPythonExe();
        const out = execFileSync(pythonExe, [scriptPath, "--scout", q, "--limit", String(limit || 12)], {
          timeout: 40000,
          encoding: "utf-8",
        });
        const scoutData = JSON.parse(out);
        return NextResponse.json({
          status: "success",
          scout: scoutData,
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `War Map scout failed: ${err.message}`,
        }, { status: 500 });
      }
    }

    // 4. Ingest Episode / Online Video / Local Video (Fixes 400 Bad Request)
    if (action === "ingest_episode" || action === "auto_fetch_create") {
      let { videoPath, videoUrl, customTitle, guestName, channelId, whisperModel, language } = body;
      const targetSource = (videoPath || videoUrl || "").trim();
      const whisperArg = typeof whisperModel === "string" && whisperModel.trim() ? whisperModel.trim() : "auto";
      const languageArg = typeof language === "string" && language.trim() ? language.trim() : "auto";

      let resolvedPath = targetSource;

      // A. If targetSource is empty, fallback to the primary discovered video
      if (!resolvedPath) {
        const discovered = getDiscoveredVideos();
        if (discovered.length > 0 && fs.existsSync(discovered[0].path)) {
          resolvedPath = discovered[0].path;
          customTitle = customTitle || discovered[0].filename.replace(/\.mp4$/i, "");
        } else {
          return NextResponse.json({
            status: "error",
            message: "No video provided. Please paste a YouTube link or select an episode."
          }, { status: 400 });
        }
      }

      const pythonExe = getPythonExe();
      const logFile = path.resolve(PIPELINE_DIR, "ingestion_latest.log");
      const outLog = fs.openSync(logFile, "a");
      const spawnEnv = {
        ...process.env,
        OMP_NUM_THREADS: "2",
        MKL_NUM_THREADS: "2",
        KMP_DUPLICATE_LIB_OK: "TRUE"
      };

      // Set initial status so UI immediately updates
      try {
        fs.writeFileSync(STATUS_PATH, JSON.stringify({
          active: true,
          stage: "INITIATING",
          progress: 5,
          message: `Autonomous Ingestion triggered for: ${customTitle || path.basename(resolvedPath)}`,
          title: customTitle || path.basename(resolvedPath),
          timestamp: Math.floor(Date.now() / 1000)
        }, null, 2));
      } catch { }

      const profs = loadChannelProfiles();
      const targetChan = profs.channels.find((c: any) => c.id === (channelId || profs.active_channel_id)) || profs.channels[0] || null;
      const hostArg = targetChan?.host_name || targetChan?.name || "";

      // B. If it's an existing local file
      if (fs.existsSync(resolvedPath)) {
        const ingestScript = path.resolve(PIPELINE_DIR, "scripts", "dynamic_podcast_pipeline.py");
        const args = [ingestScript, "--video", resolvedPath];
        if (customTitle) args.push("--title", customTitle);
        if (guestName) args.push("--guest", guestName);
        if (hostArg) args.push("--host", hostArg);
        if (whisperArg && whisperArg !== "auto") args.push("--whisper-model", whisperArg);
        if (languageArg && languageArg !== "auto") args.push("--language", languageArg);

        const proc = spawn(pythonExe, args, { detached: true, stdio: ["ignore", outLog, outLog], env: spawnEnv });
        proc.unref();

        return NextResponse.json({
          status: "success",
          message: `Podcast Ingestion started for: ${path.basename(resolvedPath)}. Processing in background.`
        });
      }

      // C. If it's a YouTube URL, Video ID, or Online Stream
      const isOnline = resolvedPath.startsWith("http") || resolvedPath.startsWith("@") || /^[a-zA-Z0-9_-]{11}$/.test(resolvedPath);
      if (isOnline) {
        const fetcherScript = path.resolve(PIPELINE_DIR, "scripts", "channel_fetcher.py");
        const args = [fetcherScript, "--auto-create", "--source", resolvedPath];
        if (customTitle) args.push("--title", customTitle);
        if (guestName) args.push("--guest", guestName);
        if (hostArg) args.push("--host", hostArg);
        if (whisperArg && whisperArg !== "auto") args.push("--whisper-model", whisperArg);
        if (languageArg && languageArg !== "auto") args.push("--language", languageArg);

        const proc = spawn(pythonExe, args, { detached: true, stdio: ["ignore", outLog, outLog], env: spawnEnv });
        proc.unref();

        return NextResponse.json({
          status: "success",
          message: `Autonomous Ingestion triggered for YouTube video: ${customTitle || resolvedPath}. Background pipeline is retrieving stream and synthesizing content.`
        });
      }

      return NextResponse.json({
        status: "error",
        message: `Video path or link could not be resolved: ${resolvedPath}`
      }, { status: 400 });
    }

    // Resolve active episode & active creator context for all clip actions
    const resolveEpisodeContext = (reqEpisodeId?: string) => {
      const cat = loadCatalog();
      const eps = cat.episodes || [];
      const epId = reqEpisodeId || cat.active_episode_id || eps[0]?.id;
      const ep = eps.find((e: any) => e.id === epId) || eps[0] || {};
      const dirs = ep.directories || {};
      const profs = loadChannelProfiles();
      const chan = profs.channels.find((c: any) => c.id === profs.active_channel_id) || profs.channels[0] || null;
      return {
        ep,
        chan,
        longClipsManifest: dirs.long_clips_manifest || path.join(PIPELINE_DIR, "analysis", "long_clips.json"),
        shortsManifest: dirs.shorts_manifest || path.join(PIPELINE_DIR, "output_10outof10", "manifest_10outof10.json"),
        transcriptPath: dirs.transcript_path || path.join(PIPELINE_DIR, "transcripts", "podcast_transcript.json"),
        longClipsOutputDir: dirs.long_clips_output || DEFAULT_LONG_CLIPS_DIR,
        shortsOutputDir: dirs.shorts_output || DEFAULT_SHORTS_DIR
      };
    };

    if (action === "update_transcript") {
      const { clipId, type, cues, episodeId } = body;
      if (!clipId || !cues || !Array.isArray(cues)) {
        return NextResponse.json({ status: "error", message: "Invalid clipId or cues payload" }, { status: 400 });
      }
      const ctx = resolveEpisodeContext(episodeId);
      const targetDir = type === "long" ? ctx.longClipsOutputDir : ctx.shortsOutputDir;
      const tPath = path.join(targetDir, `${clipId}_transcript.json`);
      let existingData: any = {};
      if (fs.existsSync(tPath)) {
        try {
          existingData = JSON.parse(fs.readFileSync(tPath, "utf-8"));
        } catch { }
      }
      existingData.cues = cues;
      fs.writeFileSync(tPath, JSON.stringify(existingData, null, 2), "utf-8");

      // Synchronize and write updated standard SRT file
      const srtLines = cues.map((c: any, idx: number) => {
        const sTime = formatSrtTime(c.start || 0);
        const eTime = formatSrtTime(c.end || 0);
        return `${idx + 1}\n${sTime} --> ${eTime}\n${c.text || ""}\n`;
      }).join("\n");
      const srtPath = path.join(targetDir, `${clipId}.srt`);
      fs.writeFileSync(srtPath, srtLines, "utf-8");

      return NextResponse.json({ status: "success", message: "Transcript and SRT updated and synchronized successfully" });
    }

    if (action === "rerender_clip") {
      const { clipId, preset, framingMode, episodeId } = body;
      if (!clipId) {
        return NextResponse.json({ status: "error", message: "clipId is required for re-rendering" }, { status: 400 });
      }

      const ctx = resolveEpisodeContext(episodeId);
      const selectedPreset = (preset || ctx.chan?.style_preset || "SHAMANI_STUDIO_PRO").toUpperCase();
      const selectedFraming = (framingMode || "AMBIENT_9_16").toUpperCase();
      const pythonExe = getPythonExe();
      const rerenderScript = path.resolve(PIPELINE_DIR, "scripts", "re_render_golden_shorts.py");

      const args = [
        rerenderScript,
        "--clip-id", clipId,
        "--preset", selectedPreset,
        "--framing-mode", selectedFraming,
        "--output-dir", ctx.shortsOutputDir,
        "--transcript-path", ctx.transcriptPath
      ];
      if (ctx.ep?.video_path && fs.existsSync(ctx.ep.video_path)) {
        args.push("--video-path", ctx.ep.video_path);
      }

      try {
        const out = execFileSync(pythonExe, args, {
          timeout: 90000,
          encoding: "utf-8"
        });

        return NextResponse.json({
          status: "success",
          message: `Successfully re-rendered ${clipId} with preset ${selectedPreset} (${selectedFraming})`,
          clipId,
          preset: selectedPreset,
          framingMode: selectedFraming,
          log: out.slice(-400)
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `Re-rendering failed: ${err.message}`
        }, { status: 500 });
      }
    }

    if (action === "render_long_clip") {
      const { clipId, episodeId } = body;
      if (!clipId) {
        return NextResponse.json({ status: "error", message: "clipId is required for masterclass render" }, { status: 400 });
      }

      const ctx = resolveEpisodeContext(episodeId);
      let longClipsList: any[] = [];
      if (fs.existsSync(ctx.longClipsManifest)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(ctx.longClipsManifest, "utf-8"));
          longClipsList = parsed.long_clips || [];
        } catch { }
      }
      const clipDef = longClipsList.find((c: any) => c.id === clipId);
      if (!clipDef) {
        return NextResponse.json({ status: "error", message: `Long clip definition not found: ${clipId}` }, { status: 404 });
      }

      const sourceVideo = ctx.ep?.video_path;
      if (!sourceVideo || !fs.existsSync(sourceVideo)) {
        return NextResponse.json({
          status: "error",
          message: "Source podcast video file not found on disk for this episode"
        }, { status: 404 });
      }

      const outputPath = path.join(ctx.longClipsOutputDir, `${clipId}.mp4`);
      const engineScript = path.resolve(REPO_ROOT, "local_tools", "long_form", "long_form_masterclass_engine.py");
      const pythonExe = getPythonExe();
      const watermark = ctx.chan?.clips_channel?.watermark || `${(ctx.chan?.show_title || ctx.chan?.name || "STUDIO").toUpperCase()} // CLIPS`;
      const hostName = ctx.chan?.host_name || ctx.chan?.name || "Creator";
      const hostHandle = ctx.chan?.handle || "@creator";
      const showName = ctx.chan?.show_title || ctx.chan?.name || "Podcast Studio";

      const args = [
        engineScript,
        "--podcast", sourceVideo,
        "--start", String(clipDef.start_sec ?? 0),
        "--end", String(clipDef.end_sec ?? 180),
        "--title", clipDef.lower_third_banner || clipDef.topic || clipDef.title_primary || clipId,
        "--output", outputPath,
        "--guest", ctx.ep?.guest || "Featured Guest",
        "--role", clipDef.theme || "Podcast Conversation",
        "--watermark", watermark,
        "--host", hostName,
        "--host-handle", hostHandle,
        "--show", showName
      ];
      if (clipDef.cold_open_hook?.start_sec != null && clipDef.cold_open_hook?.end_sec != null) {
        args.push("--co-start", String(clipDef.cold_open_hook.start_sec), "--co-end", String(clipDef.cold_open_hook.end_sec));
      }

      try {
        const out = execFileSync(pythonExe, args, {
          timeout: 180000,
          encoding: "utf-8"
        });

        return NextResponse.json({
          status: "success",
          message: `Rendered 16:9 Broadcast Masterclass "${clipId}" for ${ctx.chan?.clips_channel?.name || showName}!`,
          clipId,
          outputPath,
          log: out.slice(-400)
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `Masterclass render failed: ${err.message}`
        }, { status: 500 });
      }
    }

    if (action === "splice_broll") {
      const { clipId, episodeId } = body;
      if (!clipId) {
        return NextResponse.json({ status: "error", message: "clipId is required" }, { status: 400 });
      }

      const ctx = resolveEpisodeContext(episodeId);
      const inputVideo = path.join(ctx.shortsOutputDir, `${clipId}.mp4`);
      const transcriptFile = path.join(ctx.shortsOutputDir, `${clipId}_transcript.json`);
      const outputVideo = path.join(ctx.shortsOutputDir, `${clipId}_broll.mp4`);

      if (!fs.existsSync(inputVideo)) {
        return NextResponse.json({ status: "error", message: `Source video not found: ${inputVideo}` }, { status: 404 });
      }

      const pythonExe = getPythonExe();
      const brollScript = path.resolve(REPO_ROOT, "local_tools", "broll", "broll_splicer.py");

      const args = [
        brollScript,
        "--input-video", inputVideo,
        "--output-video", outputVideo
      ];
      if (fs.existsSync(transcriptFile)) {
        args.push("--transcript-path", transcriptFile);
      }
      // Pass framing mode from learned style so B-roll respects the layout
      const matrixPath = ctx.ep?.directories?.matrix_manifest || path.join(path.dirname(ctx.shortsOutputDir), "publishing_matrix.json");
      let brollFraming = "LETTERBOX_HOOK_TOP";
      if (fs.existsSync(matrixPath)) {
        try {
          const mx = JSON.parse(fs.readFileSync(matrixPath, "utf-8"));
          brollFraming = mx?.learned_style?.learned_layout || (mx?.creator_profile?.style_preset?.includes("DOAC") ? "AMBIENT_9_16" : "LETTERBOX_HOOK_TOP");
        } catch { }
      }
      args.push("--framing-mode", brollFraming);

      try {
        const out = execFileSync(pythonExe, args, {
          timeout: 60000,
          encoding: "utf-8"
        });

        if (fs.existsSync(outputVideo)) {
          const backupOriginal = path.join(ctx.shortsOutputDir, `${clipId}_orig.mp4`);
          if (!fs.existsSync(backupOriginal)) {
            try { fs.copyFileSync(inputVideo, backupOriginal); } catch { }
          }
          try { fs.copyFileSync(outputVideo, inputVideo); } catch { }
        }

        return NextResponse.json({
          status: "success",
          message: `Successfully spliced contextual B-roll cutaways into ${clipId}!`,
          clipId,
          log: out.slice(-300)
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `B-roll splicing failed: ${err.message}`
        }, { status: 500 });
      }
    }

    if (action === "queue_for_audit") {
      const { clipId, episodeId, topic, generatedTitle, generatedDescription, generatedTags, pinnedCommentText, videoStyle } = body;
      if (!clipId || !topic) {
        return NextResponse.json({ status: "error", message: "clipId and topic are required" }, { status: 400 });
      }

      try {
        const ctx = resolveEpisodeContext(episodeId);
        const isShort = !(videoStyle || "").includes("16_9");
        const clipDir = isShort ? ctx.shortsOutputDir : ctx.longClipsOutputDir;
        const videoPath = path.join(clipDir, `${clipId}.mp4`);
        const thumbPath = path.join(clipDir, `${clipId}_thumb.jpg`);
        let videoUrl = fs.existsSync(videoPath) ? `/api/pipeline/podcast/media?type=${isShort ? "short" : "long"}&file=${clipId}.mp4&episodeId=${ctx.ep?.id || ""}` : null;
        let thumbnailUrl = fs.existsSync(thumbPath) ? `/api/pipeline/podcast/media?type=${isShort ? "short" : "long"}&file=${clipId}_thumb.jpg&episodeId=${ctx.ep?.id || ""}` : null;

        let r2Synced = false;
        if (isR2Configured()) {
          const epSlug = ctx.ep?.id || "episode";
          if (fs.existsSync(videoPath)) {
            const vidUpload = await uploadLocalFileToR2(videoPath, `simplyytr/${epSlug}/${clipId}.mp4`);
            if (vidUpload.uploaded && vidUpload.url) {
              videoUrl = vidUpload.url;
              r2Synced = true;
            }
          }
          if (fs.existsSync(thumbPath)) {
            const thUpload = await uploadLocalFileToR2(thumbPath, `simplyytr/${epSlug}/${clipId}_thumb.jpg`);
            if (thUpload.uploaded && thUpload.url) {
              thumbnailUrl = thUpload.url;
            }
          }
        }

        const job = await prisma.renderJob.create({
          data: {
            status: "READY",
            topic: topic || clipId,
            generatedTitle: generatedTitle || null,
            generatedDescription: generatedDescription || null,
            generatedTags: Array.isArray(generatedTags) ? generatedTags : [],
            pinnedCommentText: pinnedCommentText || null,
            videoUrl,
            thumbnailUrl,
            renderEngine: "HYBRID",
            videoStyle: videoStyle || "SHORT_9_16",
            statusMessage: `Queued from podcast clip ${clipId}${r2Synced ? " (Cloud R2 synced)" : ""} — awaiting manual/24-7 publish`,
          },
        });

        return NextResponse.json({
          status: "success",
          message: `Clip "${clipId}" queued as RenderJob ${job.id.slice(-8)} (${r2Synced ? "R2 Cloud Synced • " : ""}status=READY).`,
          jobId: job.id,
          r2Synced,
        });
      } catch (err: any) {
        return NextResponse.json({
          status: "error",
          message: `Failed to queue for audit: ${err.message}`
        }, { status: 500 });
      }
    }

    if (action === "open_capcut") {
      if (CAPCUT_EXE && fs.existsSync(CAPCUT_EXE)) {
        exec(`"${CAPCUT_EXE}"`, (err) => {
          if (err) console.error("Error launching CapCut:", err);
        });
        return NextResponse.json({ status: "success", message: "CapCut Desktop launched successfully" });
      } else {
        return NextResponse.json({ status: "error", message: "CapCut executable not found" }, { status: 404 });
      }
    }

    return NextResponse.json({ status: "error", message: "Unknown action" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ status: "error", message: error.message }, { status: 500 });
  }
}
