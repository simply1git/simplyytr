"use client";

import { useMemo, useEffect, RefObject, useState, useRef } from "react";
import { CreatorProfile, FramingMode, PodcastClip, WordTiming } from "./types";
import { resolveCreatorColors, SUBTITLE_PRESETS } from "./constants";

interface HeroStagePlayerProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  clip: PodcastClip | null;
  activeCreator: CreatorProfile | null;
  framingMode: FramingMode;
  onFramingModeChange: (mode: FramingMode) => void;
  activePreset: string;
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  onSeekToTime: (time: number) => void;
  onRerenderClip: () => void;
  onRenderLongClip: () => void;
  onSpliceBroll: () => void;
  onLaunchCapcut: () => void;
  isRerendering: boolean;
  isRenderingLong: boolean;
  isSplicingBroll: boolean;
}

function formatClock(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "00:00.0";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

export function HeroStagePlayer({
  videoRef,
  clip,
  activeCreator,
  framingMode,
  onFramingModeChange,
  activePreset,
  currentTime,
  onTimeUpdate,
  onSeekToTime,
  onRerenderClip,
  onRenderLongClip,
  onSpliceBroll,
  onLaunchCapcut,
  isRerendering,
  isRenderingLong,
  isSplicingBroll,
}: HeroStagePlayerProps) {
  const [liveHudEnabled, setLiveHudEnabled] = useState<boolean>(false);
  const [safeZonesEnabled, setSafeZonesEnabled] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const isLongClip = Boolean(clip?.format?.includes("16:9") || clip?.id?.startsWith("clip_"));
  const clipStartOffset = clip?.start ?? clip?.start_sec ?? 0;
  const totalDuration = useMemo(() => {
    const rawDur = clip?.duration_sec || clip?.duration || 35;
    return rawDur > 0 ? rawDur : 35;
  }, [clip]);

  useEffect(() => {
    setIsPlaying(false);
    setLiveHudEnabled(Boolean(clip && !clip.is_rendered));
  }, [clip?.id, clip?.is_rendered, totalDuration]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) vid.play().catch(() => {});
    else vid.pause();
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 0.75];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const handleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  // Keyboard NLE shortcuts (Space: play/pause, Left/Right: -/+2s) when not typing inside a control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" && videoRef.current) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        onSeekToTime(Math.min(totalDuration, currentTime + 2));
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        onSeekToTime(Math.max(0, currentTime - 2));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [videoRef, currentTime, totalDuration, onSeekToTime]);

  const activeMediaSrc = useMemo(() => {
    if (!clip) return null;
    if (framingMode === "SPLIT_9_16" && clip.split_video_url) {
      return clip.split_video_url;
    }
    return clip.video_url || null;
  }, [clip, framingMode]);

  const normalizedWords = useMemo(() => {
    const cues = clip?.transcript_cues || [];
    const words: Array<WordTiming & { relStart: number; relEnd: number }> = [];
    for (const c of cues) {
      if (Array.isArray(c.words) && c.words.length > 0) {
        for (const w of c.words) {
          const rs = w.start >= clipStartOffset && clipStartOffset > 0 ? w.start - clipStartOffset : w.start;
          const re = w.end >= clipStartOffset && clipStartOffset > 0 ? w.end - clipStartOffset : w.end;
          words.push({
            ...w,
            relStart: Math.max(0, rs),
            relEnd: Math.max(0.05, re),
          });
        }
      } else if (c.text) {
        const rs = c.start >= clipStartOffset && clipStartOffset > 0 ? c.start - clipStartOffset : c.start;
        const re = c.end >= clipStartOffset && clipStartOffset > 0 ? c.end - clipStartOffset : c.end;
        words.push({
          word: c.text,
          start: c.start,
          end: c.end,
          relStart: Math.max(0, rs),
          relEnd: Math.max(0.2, re),
        });
      }
    }
    return words;
  }, [clip?.transcript_cues, clipStartOffset]);

  const activePhrase = useMemo(() => {
    if (normalizedWords.length === 0) return null;
    const activeIdx = normalizedWords.findIndex((w) => currentTime >= w.relStart && currentTime <= w.relEnd + 0.12);
    const idx = activeIdx >= 0 ? activeIdx : normalizedWords.findIndex((w) => w.relStart > currentTime) - 1;
    if (idx < 0) return null;
    const chunkSize = activePreset === "HORMOZI_BEAST_POP" ? 2 : 3;
    const chunkStart = Math.floor(idx / chunkSize) * chunkSize;
    return {
      words: normalizedWords.slice(chunkStart, chunkStart + chunkSize),
      activeWordIndex: idx - chunkStart,
    };
  }, [normalizedWords, currentTime, activePreset]);

  const presetSpec = SUBTITLE_PRESETS.find((p) => p.id === activePreset) || SUBTITLE_PRESETS[0];
  const creatorColors = resolveCreatorColors(activeCreator?.brand_colors, activePreset);
  const watermarkText = isLongClip
    ? activeCreator?.clips_channel?.watermark || `${(activeCreator?.show_title || "STUDIO").toUpperCase()} // CLIPS`
    : activeCreator?.shorts_channel?.watermark || `${(activeCreator?.show_title || "STUDIO").toUpperCase()} // SHORTS`;

  const timelineCueBlocks = useMemo(() => {
    const cues = clip?.transcript_cues || [];
    return cues.slice(0, 40).map((c) => {
      const rs = c.start >= clipStartOffset && clipStartOffset > 0 ? c.start - clipStartOffset : c.start;
      const re = c.end >= clipStartOffset && clipStartOffset > 0 ? c.end - clipStartOffset : c.end;
      const leftPct = Math.max(0, Math.min(100, (rs / totalDuration) * 100));
      const widthPct = Math.max(1.2, Math.min(100 - leftPct, ((re - rs) / totalDuration) * 100));
      return { leftPct, widthPct, text: c.text, timeSec: rs };
    });
  }, [clip?.transcript_cues, clipStartOffset, totalDuration]);

  if (!clip) {
    return (
      <section className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#09090B]">
        <span className="material-symbols-outlined text-5xl text-zinc-700 mb-3">smart_display</span>
        <h3 className="text-base font-bold text-white font-sora">Select or Ingest a Clip to Open Stage</h3>
        <p className="text-xs text-zinc-400 max-w-md mt-1 leading-relaxed">
          Pick any viral short or 16:9 broadcast masterclass from the left clip rail, or ingest a new episode.
        </p>
      </section>
    );
  }

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#09090B] min-h-0">
      {/* Stage Top Toolbar */}
      <div className="px-4 py-2 border-b border-white/[0.08] bg-[#0D0E13] flex items-center justify-between gap-2 overflow-x-auto shrink-0">
        {/* Framing Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-black/50 border border-white/[0.07] shrink-0">
          {(
            [
              { id: "AMBIENT_9_16", label: "Ambient", icon: "crop_portrait" },
              { id: "SPLIT_9_16", label: "Dual Split", icon: "view_agenda" },
              { id: "CINEMA_16_9", label: "Cinema 16:9", icon: "crop_16_9" },
            ] as const
          ).map((f) => {
            const active = framingMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onFramingModeChange(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "text-zinc-400 hover:text-white border border-transparent"
                }`}
              >
                <span className="material-symbols-outlined text-[13px]">{f.icon}</span>
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live HUD, Safe Zones & Mastering Metrics */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLiveHudEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap transition-all duration-150 cursor-pointer ${
              liveHudEnabled
                ? "bg-purple-500/15 text-purple-300 border-purple-500/40"
                : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border-white/[0.08]"
            }`}
            title="Preview CSS karaoke captions & creator watermark overlay"
          >
            <span className="material-symbols-outlined text-[13px]">subtitles</span>
            Live Style HUD
          </button>

          <button
            type="button"
            onClick={() => setSafeZonesEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap transition-all duration-150 cursor-pointer ${
              safeZonesEnabled
                ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border-white/[0.08]"
            }`}
            title="Toggle Shorts / Reels UI keep-out safe zones"
          >
            <span className="material-symbols-outlined text-[13px]">grid_on</span>
            Safe Zones
          </button>

          <div className="hidden xl:flex items-center gap-1.5 text-[10px] font-mono text-zinc-400 pl-2 border-l border-white/10">
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
              0.0ms Sync
            </span>
            <span className="px-1.5 py-0.5 rounded bg-white/[0.04] text-zinc-300">{clip.resolution || "1080p"}</span>
            <span className="px-1.5 py-0.5 rounded bg-white/[0.04] text-zinc-300">{clip.audio_lufs || "-14.0 LUFS"}</span>
          </div>
        </div>
      </div>

      {/* Unobstructed Adaptive Video Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden relative bg-[radial-gradient(ellipse_at_center,rgba(6,182,212,0.06),transparent_65%)]">
        <div
          ref={stageContainerRef}
          onClick={activeMediaSrc ? togglePlayPause : undefined}
          className={`relative bg-black rounded-2xl overflow-hidden border border-white/[0.12] shadow-[0_24px_70px_rgba(0,0,0,0.85)] flex items-center justify-center group ${
            framingMode === "CINEMA_16_9"
              ? "w-full max-w-3xl max-h-full aspect-video"
              : "h-full max-h-[540px] aspect-[9/16]"
          } ${activeMediaSrc ? "cursor-pointer" : ""}`}
        >
          {activeMediaSrc ? (
            <>
              <video
                key={`${clip.id}-${framingMode}-${activeMediaSrc}`}
                ref={videoRef}
                src={activeMediaSrc}
                playsInline
                muted={isMuted}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => {
                  e.currentTarget.playbackRate = playbackRate;
                }}
                className={`w-full h-full ${
                  framingMode === "AMBIENT_9_16" && isLongClip ? "object-cover" : "object-contain"
                }`}
              />
              {/* Clean Play Badge Only When Paused (Zero Caption Overlap!) */}
              {!isPlaying && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors">
                  <div className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-2xl group-hover:scale-105 transition-transform duration-150">
                    <span className="material-symbols-outlined text-[30px] ml-0.5">play_arrow</span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-6 text-center space-y-3">
              {clip.thumbnail_url ? (
                <img src={clip.thumbnail_url} alt={clip.title || clip.id} className="max-h-60 rounded-xl mx-auto opacity-65" />
              ) : (
                <span className="material-symbols-outlined text-5xl text-zinc-600">pending</span>
              )}
              <div className="space-y-1">
                <p className="text-xs font-bold text-white">Source Ready — Video Not Yet Rendered</p>
                <p className="text-[11px] text-zinc-400">
                  Click <strong className="text-cyan-400">{isLongClip ? "Render Masterclass" : "Burn Render"}</strong> below to synthesize this clip.
                </p>
              </div>
            </div>
          )}

          {/* LIVE ZERO-LATENCY STYLE PREVIEW OVERLAY HUD */}
          {liveHudEnabled && (
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 select-none">
              <div className="flex flex-col items-center gap-1.5 pt-2">
                <div className="w-full flex justify-between items-center">
                  {clip.is_rendered ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] font-mono font-bold text-amber-200">
                      HUD Preview
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="px-2 py-0.5 rounded bg-black/55 backdrop-blur-sm border border-white/15 text-[9px] font-mono font-bold text-white/80 tracking-wider">
                    {watermarkText}
                  </span>
                </div>
                {!isLongClip && (clip.banner || clip.title) && (
                  <div
                    className="px-3 py-1 rounded text-center text-xs sm:text-sm font-black tracking-wide uppercase max-w-[90%]"
                    style={{
                      color: creatorColors.bannerGlow,
                      textShadow: `0 0 14px ${creatorColors.bannerGlow}99, 0 2px 4px #000`,
                    }}
                  >
                    {(clip.banner || clip.title || "").slice(0, 42)}
                  </div>
                )}
              </div>

              {activePhrase && !isLongClip && (
                <div className="pb-12 flex justify-center">
                  <div
                    className={`px-3 py-1.5 rounded-xl text-center leading-tight transition-all duration-75 ${presetSpec.fontClass} ${
                      presetSpec.isPill ? "bg-black/80 backdrop-blur-md border border-white/10" : ""
                    }`}
                    style={{
                      textShadow: presetSpec.isPill ? "none" : "0 3px 10px rgba(0,0,0,0.95), 0 0 2px #000",
                    }}
                  >
                    {activePhrase.words.map((w, i) => {
                      const isActive = i === activePhrase.activeWordIndex;
                      return (
                        <span
                          key={`${w.word}-${i}`}
                          className="inline-block mx-1 transition-transform duration-75"
                          style={{
                            color: isActive ? creatorColors.primaryHighlight : "#F3F4F6",
                            backgroundColor: isActive && presetSpec.isHighlighter ? "#FFF04B" : "transparent",
                            padding: isActive && presetSpec.isHighlighter ? "0 4px" : "0",
                            borderRadius: isActive && presetSpec.isHighlighter ? "4px" : "0",
                            transform: isActive ? "scale(1.12)" : "scale(1)",
                            textShadow: isActive
                              ? `0 0 16px ${creatorColors.accent}, 0 2px 4px #000`
                              : "0 2px 6px rgba(0,0,0,0.9)",
                            ...(isActive && presetSpec.isHighlighter ? { color: "#111", textShadow: "none" } : {}),
                          }}
                        >
                          {w.word}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MOBILE SAFE-ZONE GUIDES */}
          {safeZonesEnabled && framingMode !== "CINEMA_16_9" && (
            <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-amber-400/60 rounded-2xl">
              <div className="h-[9%] bg-rose-500/15 border-b border-dashed border-rose-400/50 flex items-center justify-start px-3">
                <span className="text-[8px] font-mono font-bold text-rose-200 uppercase">OS Top Header Zone</span>
              </div>
              <div className="absolute right-1.5 bottom-[20%] w-8 h-[32%] bg-rose-500/15 border border-dashed border-rose-400/50 rounded-lg flex flex-col items-center justify-around py-1.5 text-[9px] text-rose-200">
                <span>♥</span>
                <span>💬</span>
                <span>↗</span>
              </div>
              <div className="absolute bottom-[13%] inset-x-0 h-[9%] bg-rose-500/15 border-y border-dashed border-rose-400/50 flex items-center justify-start px-3">
                <span className="text-[8px] font-mono font-bold text-rose-200 uppercase">Caption / Handle Safe Limit</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Unobstructed NLE Transport Bar + Unified Action Bar */}
      <div className="px-4 py-2.5 border-t border-white/[0.08] bg-[#0D0E13] flex flex-wrap items-center justify-between gap-2">
        {/* Precision Transport Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlayPause}
            disabled={!activeMediaSrc}
            aria-label={isPlaying ? "Pause clip" : "Play clip"}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">{isPlaying ? "pause" : "play_arrow"}</span>
          </button>

          <button
            type="button"
            onClick={() => onSeekToTime(Math.max(0, currentTime - 5))}
            disabled={!activeMediaSrc}
            title="Skip back 5 seconds"
            aria-label="Skip back 5 seconds"
            className="h-8 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 font-mono text-[10px] font-bold disabled:opacity-40 cursor-pointer"
          >
            -5s
          </button>

          <button
            type="button"
            onClick={() => onSeekToTime(Math.min(totalDuration, currentTime + 5))}
            disabled={!activeMediaSrc}
            title="Skip forward 5 seconds"
            aria-label="Skip forward 5 seconds"
            className="h-8 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 font-mono text-[10px] font-bold disabled:opacity-40 cursor-pointer"
          >
            +5s
          </button>

          <button
            type="button"
            onClick={cyclePlaybackRate}
            disabled={!activeMediaSrc}
            title="Cycle playback speed"
            aria-label="Cycle playback speed"
            className="h-8 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-cyan-300 font-mono text-[10px] font-bold disabled:opacity-40 cursor-pointer tabular-nums"
          >
            {playbackRate}x
          </button>

          <button
            type="button"
            onClick={toggleMute}
            disabled={!activeMediaSrc}
            aria-label={isMuted ? "Unmute audio" : "Mute audio"}
            className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">{isMuted ? "volume_off" : "volume_up"}</span>
          </button>

          <button
            type="button"
            onClick={handleFullscreen}
            disabled={!activeMediaSrc}
            aria-label="Toggle fullscreen player"
            className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">fullscreen</span>
          </button>
        </div>

        {/* Render, B-Roll & Export Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isLongClip ? (
            <>
              <button
                type="button"
                onClick={onRerenderClip}
                disabled={isRerendering}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-[0_0_20px_rgba(16,185,129,0.22)] transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <span className={`material-symbols-outlined text-[15px] ${isRerendering ? "animate-spin" : ""}`}>
                  {isRerendering ? "sync" : "auto_fix_high"}
                </span>
                {isRerendering ? "Rendering..." : `Burn Render (${presetSpec.name.split(" ")[0]})`}
              </button>

              <button
                type="button"
                onClick={onSpliceBroll}
                disabled={isSplicingBroll || !clip.is_rendered}
                className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 border border-white/[0.08] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-40 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-amber-400">burst_mode</span>
                {isSplicingBroll ? "Splicing..." : "Splice B-Roll"}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onRenderLongClip}
              disabled={isRenderingLong}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-[0_0_20px_rgba(6,182,212,0.25)] transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <span className={`material-symbols-outlined text-[15px] ${isRenderingLong ? "animate-spin" : ""}`}>
                {isRenderingLong ? "sync" : "movie"}
              </span>
              {isRenderingLong ? "Rendering 16:9..." : "Render Broadcast Masterclass"}
            </button>
          )}

          <button
            type="button"
            onClick={onLaunchCapcut}
            className="hidden sm:flex px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/35 text-xs font-bold items-center gap-1.5 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">content_cut</span>
            CapCut
          </button>

          {clip.download_url && (
            <a
              href={clip.download_url}
              download
              className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-white border border-white/10 text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <span className="material-symbols-outlined text-[15px] text-emerald-400">download</span>
              MP4
            </a>
          )}
        </div>
      </div>

      {/* Interactive Timeline Scrubber Dock */}
      <div className="px-4 py-2.5 border-t border-white/[0.06] bg-[#090A0E] space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono">
          <div className="flex items-center gap-3">
            <span className="text-cyan-400 font-bold tabular-nums">
              {formatClock(currentTime)} <span className="text-zinc-500">/ {formatClock(totalDuration)}</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25">
              ⚡ Hook Window: 0.0s–3.0s
            </span>
            <span className="hidden sm:inline text-zinc-400 tabular-nums">
              {timelineCueBlocks.length} Speech Beats
            </span>
          </div>
          <span className="text-zinc-400 hidden md:inline">
            {hoverSec !== null ? `Seek to ${formatClock(hoverSec)}` : "Space: Play/Pause • ←/→: ±2s"}
          </span>
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Clip playback timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalDuration)}
          aria-valuenow={Math.round(currentTime)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setHoverSec(ratio * totalDuration);
          }}
          onMouseLeave={() => setHoverSec(null)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeekToTime(ratio * totalDuration);
          }}
          className="relative h-9 rounded-xl bg-[#13151D] border border-white/[0.08] overflow-hidden cursor-pointer select-none group"
        >
          <div
            className="absolute inset-y-0 left-0 bg-amber-500/15 border-r border-amber-400/50"
            style={{ width: `${Math.min(20, (3 / totalDuration) * 100)}%` }}
          />

          {timelineCueBlocks.map((blk, i) => (
            <div
              key={i}
              title={`${blk.timeSec.toFixed(1)}s: ${blk.text}`}
              style={{ left: `${blk.leftPct}%`, width: `${blk.widthPct}%` }}
              className="absolute top-2 bottom-2 rounded-sm bg-cyan-500/35 hover:bg-cyan-400/70 border-r border-black/40 transition-colors"
            />
          ))}

          {(clip.chapters || []).map((ch, idx) => {
            const parts = ch.timestamp.split(":").map(Number);
            const sec = parts.length === 2 ? parts[0] * 60 + parts[1] : (parts[0] * 3600 + parts[1] * 60 + parts[2]);
            const pct = Math.max(0, Math.min(99, (sec / totalDuration) * 100));
            return (
              <div
                key={idx}
                title={`Chapter ${ch.timestamp}: ${ch.title}`}
                style={{ left: `${pct}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-purple-400/70"
              />
            );
          })}

          {hoverSec !== null && (
            <div
              style={{ left: `${Math.max(0, Math.min(100, (hoverSec / totalDuration) * 100))}%` }}
              className="absolute inset-y-0 w-px bg-cyan-400/50 pointer-events-none"
            />
          )}

          <div
            style={{ left: `${Math.max(0, Math.min(100, (currentTime / totalDuration) * 100))}%` }}
            className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_10px_#fff] pointer-events-none"
          >
            <div className="w-2.5 h-2.5 -ml-[4px] bg-white rounded-full shadow" />
          </div>
        </div>
      </div>
    </section>
  );
}
