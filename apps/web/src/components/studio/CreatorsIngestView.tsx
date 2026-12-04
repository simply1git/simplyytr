"use client";

import { useState, useMemo } from "react";
import { CreatorProfile, DiscoveredLocalVideo, EpisodeSummary, IngestionStatus, NicheScoutResult } from "./types";
import { CreatorAvatar } from "./CreatorAvatar";

interface CreatorsIngestViewProps {
  creators: CreatorProfile[];
  activeCreator: CreatorProfile | null;
  onSelectCreator: (id: string) => void;
  onDeleteCreator: (id: string) => Promise<void>;
  onOpenAddCreator: () => void;
  onOpenBrandingEditor: (creatorId?: string) => void;
  onAddSourceChannel: (payload: {
    channelId: string;
    handleOrUrl: string;
    channelType: "MAIN" | "CLIPS" | "SHORTS" | "PLAYLIST";
    label?: string;
  }) => Promise<boolean>;
  onRemoveSourceChannel: (channelId: string, sourceId: string) => Promise<void>;
  onCollectChannelData: (channelId: string, sourceId?: string) => Promise<void>;
  episodes: EpisodeSummary[];
  activeEpisodeId: string;
  onSwitchEpisode: (id: string) => void;
  discoveredVideos: DiscoveredLocalVideo[];
  ingestionStatus?: IngestionStatus;
  ingesting: boolean;
  onIngestUrlOrPath: (payload: { source: string; title?: string; guest?: string; whisperModel?: string; language?: string }) => Promise<void>;
  onAutoCreateVideo: (video: any, opts?: { whisperModel?: string; language?: string }) => Promise<void>;
}

const WAR_MAP_SEEDS = [
  "AI agents founder podcast",
  "wealth discipline mindset podcast",
  "longevity biohacking sleep protocol",
  "startup founder lessons interview",
];

export function CreatorsIngestView({
  creators,
  activeCreator,
  onSelectCreator,
  onDeleteCreator,
  onOpenAddCreator,
  onOpenBrandingEditor,
  onAddSourceChannel,
  onRemoveSourceChannel,
  onCollectChannelData,
  episodes,
  activeEpisodeId,
  onSwitchEpisode,
  discoveredVideos,
  ingestionStatus,
  ingesting,
  onIngestUrlOrPath,
  onAutoCreateVideo,
}: CreatorsIngestViewProps) {
  const [activeTab, setActiveTab] = useState<"CREATORS" | "WAR_MAP" | "INGEST">("CREATORS");
  const [urlInput, setUrlInput] = useState("");
  const [titleOverride, setTitleOverride] = useState("");
  const [guestOverride, setGuestOverride] = useState("");
  const [whisperModel, setWhisperModel] = useState("auto");
  const [whisperLanguage, setWhisperLanguage] = useState("auto");

  // Add Source Channel State
  const [newSourceHandleOrUrl, setNewSourceHandleOrUrl] = useState("");
  const [newSourceLabel, setNewSourceLabel] = useState("");
  const [newSourceType, setNewSourceType] = useState<"MAIN" | "CLIPS" | "SHORTS" | "PLAYLIST">("CLIPS");
  const [addingSource, setAddingSource] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [videoFilter, setVideoFilter] = useState("");
  const [breakoutOnly, setBreakoutOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // War Map Niche Scout State
  const [scoutQuery, setScoutQuery] = useState("");
  const [scouting, setScouting] = useState(false);
  const [scoutResult, setScoutResult] = useState<NicheScoutResult | null>(null);
  const [scoutError, setScoutError] = useState<string | null>(null);

  const handleRunScout = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? scoutQuery).trim();
    if (!q || scouting) return;
    if (overrideQuery) setScoutQuery(overrideQuery);
    setScouting(true);
    setScoutError(null);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scout_niche", query: q, limit: 8 }),
      });
      const data = await res.json();
      if (data.status === "success" && data.scout) {
        setScoutResult(data.scout);
      } else {
        setScoutError(data.message || "Niche scout returned no results");
      }
    } catch {
      setScoutError("Network error running War Map niche scout");
    } finally {
      setScouting(false);
    }
  };

  const sourceChannels = useMemo(() => {
    if (!activeCreator) return [];
    if (activeCreator.source_channels && activeCreator.source_channels.length > 0) {
      return activeCreator.source_channels;
    }
    return [
      {
        id: `src_${activeCreator.id}_default`,
        name: activeCreator.name,
        handle: activeCreator.handle,
        url: activeCreator.url || `https://www.youtube.com/${activeCreator.handle}`,
        type: "MAIN" as const,
        video_count: activeCreator.recent_videos?.length || 0,
      },
    ];
  }, [activeCreator]);

  const remoteVideos = useMemo(() => {
    let raw = [...(activeCreator?.recent_videos || [])];
    if (breakoutOnly) {
      raw = raw.filter((v) => v.is_breakout || (v.outlier_multiplier ?? 0) >= 3.0);
    }
    const q = videoFilter.trim().toLowerCase();
    if (q) {
      raw = raw.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          (v.source_channel_handle || "").toLowerCase().includes(q) ||
          (v.source_channel_name || "").toLowerCase().includes(q) ||
          (v.archetype || "").toLowerCase().includes(q)
      );
    }
    return raw.sort((a, b) => (b.outlier_multiplier ?? 1) - (a.outlier_multiplier ?? 1));
  }, [activeCreator?.recent_videos, videoFilter, breakoutOnly]);

  const totalBreakoutsCount = useMemo(
    () => (activeCreator?.recent_videos || []).filter((v) => v.is_breakout || (v.outlier_multiplier ?? 0) >= 3.0).length,
    [activeCreator?.recent_videos]
  );

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-7xl mx-auto w-full">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sora tracking-tight flex items-center gap-2.5">
            <span className="material-symbols-outlined text-cyan-400 text-[26px]">podcasts</span>
            Creators, War Map &amp; Autonomous Ingestion
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Manage creator feeds, scout 3x+ outlier breakouts on YouTube, and curate Shorts + Masterclasses cleanly.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#11131A] border border-white/[0.08]">
            {(
              [
                { id: "CREATORS", label: "Creators & Feeds", icon: "group" },
                { id: "WAR_MAP", label: "War Map Scout", icon: "explore" },
                { id: "INGEST", label: "Direct Ingest", icon: "upload" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all duration-150 ${activeTab === t.id
                    ? "bg-white/12 text-white border border-white/12 shadow-sm"
                    : "text-zinc-400 hover:text-white border border-transparent"
                  }`}
              >
                <span className={`material-symbols-outlined text-[15px] ${t.id === "WAR_MAP" ? "text-purple-400" : "text-cyan-400"}`}>
                  {t.icon}
                </span>
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAddCreator}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-[0_0_24px_rgba(6,182,212,0.2)] active:scale-[0.98] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">person_add</span>
            Add Creator
          </button>
        </div>
      </div>

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Configured Creators", value: String(creators.length), sub: activeCreator?.name || "Active Profile", accent: "text-white" },
          { label: "Synced Source Feeds", value: String(sourceChannels.length), sub: `${activeCreator?.recent_videos?.length || 0} videos indexed`, accent: "text-cyan-400" },
          { label: "3x+ Outlier Breakouts", value: String(totalBreakoutsCount), sub: "High-demand targets", accent: "text-amber-400" },
          { label: "Studio Episodes Ready", value: String(episodes.length), sub: `${discoveredVideos.length} local disk files`, accent: "text-emerald-400" },
        ].map((k, idx) => (
          <div key={idx} className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold block">{k.label}</span>
            <p className={`text-2xl font-black mt-1 tabular-nums ${k.accent}`}>{k.value}</p>
            <p className="text-[11px] text-zinc-400 truncate mt-0.5">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Live Ingestion Progress Bar */}
      {ingestionStatus?.active && (
        <div className="p-4 rounded-2xl bg-amber-950/25 border border-amber-500/40 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="font-bold text-amber-300 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              {ingestionStatus.stage}: {ingestionStatus.message}
            </span>
            <span className="font-bold text-white tabular-nums">{ingestionStatus.progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-cyan-400 transition-all duration-300"
              style={{ width: `${Math.max(5, ingestionStatus.progress || 0)}%` }}
            />
          </div>
        </div>
      )}

      {/* TAB 1: CREATORS, SOURCE CHANNELS & COLLECTED VIDEOS */}
      {activeTab === "CREATORS" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white font-sora uppercase tracking-wider">
                Configured Creators ({creators.length})
              </h2>
              <span className="text-xs text-zinc-400">Select a creator to view source feeds, collected videos, and output channels</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {creators.map((c) => {
                const isActive = c.id === activeCreator?.id;
                const sName = c.shorts_channel?.name || `${c.id}_shorts`;
                const cName = c.clips_channel?.name || `${c.id}_clips`;
                const srcCount = c.source_channels?.length || 1;
                const vidCount = c.recent_videos?.length || 0;
                const isConfirming = confirmDeleteId === c.id;

                return (
                  <div
                    key={c.id}
                    onClick={() => onSelectCreator(c.id)}
                    className={`p-4 rounded-2xl border transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 ${isActive
                        ? "bg-[#151824] border-cyan-500/60 shadow-[0_0_28px_rgba(6,182,212,0.12)]"
                        : "bg-[#11131A] border-white/[0.08] hover:border-white/20"
                      }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CreatorAvatar creator={c} sizeClass="w-10 h-10" textSizeClass="text-sm" />
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">{c.name}</h3>
                            <p className="text-[11px] font-mono text-zinc-400 truncate">
                              {c.handle} {c.followers ? `• ${c.followers}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[9px] font-bold">
                              ACTIVE
                            </span>
                          )}
                          {creators.length > 1 && (
                            isConfirming ? (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    onDeleteCreator(c.id);
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 rounded-md bg-zinc-700 text-zinc-200 text-[10px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(c.id);
                                }}
                                title={`Remove creator ${c.name}`}
                                aria-label={`Remove creator ${c.name}`}
                                className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/25 flex items-center justify-center cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">delete</span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 text-[11px] font-mono bg-black/40 p-3 rounded-xl border border-white/[0.06]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-300">📡 Sources</span>
                          <span className="text-white tabular-nums">
                            {srcCount} channel{srcCount === 1 ? "" : "s"} ({vidCount} videos)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-emerald-400">⚡ Shorts Out</span>
                          <span className="text-white truncate">{sName}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-cyan-400">🎬 Clips Out</span>
                          <span className="text-white truncate">{cName}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          setCollecting(true);
                          await onCollectChannelData(c.id);
                          setCollecting(false);
                        }}
                        disabled={collecting}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span className={`material-symbols-outlined text-[13px] ${collecting ? "animate-spin" : ""}`}>
                          sync
                        </span>
                        Collect Data
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCreator(c.id);
                          onOpenBrandingEditor(c.id);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-bold text-zinc-200 cursor-pointer"
                      >
                        Edit Brand Kit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeCreator && (
            <div className="p-5 rounded-2xl bg-[#11131A] border border-cyan-500/25 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
                    <span className="material-symbols-outlined text-cyan-400 text-[18px]">rss_feed</span>
                    Source Channels Collecting Data for {activeCreator.name}
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Attach YouTube channels, Shorts tabs, or playlists to automatically pull new episodes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setCollecting(true);
                    await onCollectChannelData(activeCreator.id);
                    setCollecting(false);
                  }}
                  disabled={collecting}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span className={`material-symbols-outlined text-[15px] ${collecting ? "animate-spin" : ""}`}>sync</span>
                  {collecting ? "Collecting..." : "Sync All Sources Now"}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {sourceChannels.map((src) => (
                  <div
                    key={src.id}
                    className="p-3 rounded-xl bg-black/45 border border-white/[0.07] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[9px] font-bold">
                          {src.type || "MAIN"}
                        </span>
                        <span className="text-xs font-bold text-white truncate">{src.name}</span>
                      </div>
                      <p className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">
                        {src.handle} • {src.video_count ?? 0} videos
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          setCollecting(true);
                          await onCollectChannelData(activeCreator.id, src.id);
                          setCollecting(false);
                        }}
                        title="Sync this source channel"
                        aria-label={`Sync ${src.name}`}
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-cyan-500/20 text-zinc-200 hover:text-cyan-300 flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">refresh</span>
                      </button>
                      {sourceChannels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveSourceChannel(activeCreator.id, src.id)}
                          title="Remove source channel"
                          aria-label={`Remove ${src.name}`}
                          className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-white/[0.06]">
                <input
                  id="source-channel-url"
                  name="source-channel-url"
                  aria-label="New source channel handle, URL, or playlist"
                  value={newSourceHandleOrUrl}
                  onChange={(e) => setNewSourceHandleOrUrl(e.target.value)}
                  placeholder="Paste source channel @handle, YouTube URL, or playlist URL..."
                  className="md:col-span-5 h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                />
                <input
                  id="source-channel-label"
                  name="source-channel-label"
                  aria-label="Optional label for source channel"
                  value={newSourceLabel}
                  onChange={(e) => setNewSourceLabel(e.target.value)}
                  placeholder="Label (Optional, e.g. Clips Channel)"
                  className="md:col-span-3 h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                />
                <select
                  id="source-channel-type"
                  name="source-channel-type"
                  aria-label="Source channel type"
                  value={newSourceType}
                  onChange={(e) => setNewSourceType(e.target.value as any)}
                  className="md:col-span-2 h-9 px-2.5 rounded-xl bg-black/50 border border-white/[0.1] text-xs font-mono text-white outline-none"
                >
                  <option value="MAIN">Type: MAIN</option>
                  <option value="CLIPS">Type: CLIPS</option>
                  <option value="SHORTS">Type: SHORTS</option>
                  <option value="PLAYLIST">Type: PLAYLIST</option>
                </select>
                <button
                  type="button"
                  disabled={!newSourceHandleOrUrl.trim() || addingSource}
                  onClick={async () => {
                    setAddingSource(true);
                    const ok = await onAddSourceChannel({
                      channelId: activeCreator.id,
                      handleOrUrl: newSourceHandleOrUrl.trim(),
                      channelType: newSourceType,
                      label: newSourceLabel.trim() || undefined,
                    });
                    setAddingSource(false);
                    if (ok) {
                      setNewSourceHandleOrUrl("");
                      setNewSourceLabel("");
                    }
                  }}
                  className="md:col-span-2 h-9 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">add_link</span>
                  {addingSource ? "Fetching..." : "Add Source"}
                </button>
              </div>
            </div>
          )}

          {/* Collected Remote Videos + Processed Studio Episodes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white font-sora">
                  Collected Videos ({remoteVideos.length})
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBreakoutOnly((prev) => !prev)}
                    className={`h-7 px-2.5 rounded-lg text-[10px] font-mono font-bold border cursor-pointer transition-colors ${breakoutOnly
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : "bg-black/40 text-zinc-400 border-white/10 hover:text-white"
                      }`}
                  >
                    🔥 3x Breakouts Only
                  </button>
                  <input
                    id="creators-collected-filter"
                    name="creators-collected-filter"
                    aria-label="Filter collected videos"
                    value={videoFilter}
                    onChange={(e) => setVideoFilter(e.target.value)}
                    placeholder="Filter collected..."
                    className="h-7 px-2.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-white outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {remoteVideos.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-white/[0.08] text-xs text-zinc-400">
                  {breakoutOnly
                    ? "No 3x+ outlier videos found in this creator's feed. Turn off Breakouts filter or sync more channels."
                    : "No collected videos yet. Click \u201cSync All Sources Now\u201d above."}
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {remoteVideos.map((vid) => (
                    <div
                      key={vid.id}
                      className="p-2.5 rounded-xl bg-black/45 border border-white/[0.07] hover:border-white/[0.15] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {vid.thumbnail && (
                          <img src={vid.thumbnail} alt={vid.title} className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{vid.title}</p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="text-[10px] font-mono text-zinc-400 truncate">
                              {vid.duration} {vid.views ? `• ${vid.views}` : ""}
                              {vid.duration} {vid.views ? `• ${vid.views}` : ""} {vid.age_label ? `• ${vid.age_label}` : ""}
                            </span>
                            {(vid.is_breakout || (vid.outlier_multiplier ?? 0) >= 3.0) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[9px] font-extrabold tabular-nums">
                                🔥 {vid.outlier_multiplier}x BREAKOUT
                              </span>
                            )}
                            {vid.vph !== null && vid.vph !== undefined && (
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold tabular-nums ${
                                  vid.vph >= 50
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : vid.vph >= 10
                                    ? "bg-cyan-500/15 text-cyan-300"
                                    : "bg-white/[0.06] text-zinc-400"
                                }`}
                              >
                                ⚡ {vid.vph} VPH
                              </span>
                            )}
                            {vid.archetype && vid.archetype !== "Direct Topic" && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 font-mono text-[9px]">
                                {vid.archetype}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onAutoCreateVideo(vid, {
                            whisperModel: whisperModel !== "auto" ? whisperModel : undefined,
                            language: whisperLanguage !== "auto" ? whisperLanguage : undefined,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Auto-Curate
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white font-sora">Processed Studio Episodes</h3>
                <span className="text-[11px] font-mono text-zinc-400">
                  {episodes.length} ready
                </span>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {episodes.map((ep) => {
                  const isAct = ep.id === activeEpisodeId;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => onSwitchEpisode(ep.id)}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${isAct
                          ? "bg-emerald-500/10 border-emerald-500/40"
                          : "bg-black/45 border-white/[0.07] hover:border-white/20"
                        }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{ep.title}</p>
                        <p className="text-[10px] font-mono text-zinc-400">
                          {ep.host || "Creator"} • {ep.guest} • {ep.duration_formatted} • {ep.viral_shorts_count} shorts
                        </p>
                      </div>
                      <span className={`text-[10px] font-mono font-bold shrink-0 ${isAct ? "text-emerald-400" : "text-zinc-400"}`}>
                        {isAct ? "ACTIVE" : "OPEN"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WAR MAP TERRITORY & OUTLIER SCOUT */}
      {activeTab === "WAR_MAP" && (
        <div className="p-5 rounded-2xl bg-[#11131A] border border-purple-500/25 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
                <span className="material-symbols-outlined text-purple-400 text-[18px]">explore</span>
                War Map Territory &amp; Outlier Scout (Depth-First Search)
              </h2>
              <p className="text-[11px] text-zinc-400">
                Measure real YouTube View Floor &amp; View Ceiling, detect 3x+ breakout outliers, and uncover winning title archetypes before clipping.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="war-map-seed-input"
                name="war-map-seed-input"
                aria-label="War Map seed topic query"
                value={scoutQuery}
                onChange={(e) => setScoutQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleRunScout()}
                placeholder="Seed topic (e.g. AI agents founder podcast)"
                className="h-9 w-64 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-400"
              />
              <button
                type="button"
                disabled={!scoutQuery.trim() || scouting}
                onClick={() => handleRunScout()}
                className="h-9 px-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <span className={`material-symbols-outlined text-[15px] ${scouting ? "animate-spin" : ""}`}>
                  {scouting ? "sync" : "travel_explore"}
                </span>
                {scouting ? "Scouting..." : "Scout Territory"}
              </button>
            </div>
          </div>

          {/* 1-Click Seed Suggestions */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Quick Seeds:</span>
            {WAR_MAP_SEEDS.map((seed) => (
              <button
                key={seed}
                type="button"
                onClick={() => handleRunScout(seed)}
                disabled={scouting}
                className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-purple-500/20 text-[11px] text-zinc-300 hover:text-purple-200 border border-white/[0.08] cursor-pointer transition-colors"
              >
                {seed}
              </button>
            ))}
          </div>

          {scoutError && (
            <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300 font-mono">
              {scoutError}
            </div>
          )}

          {scoutResult ? (
            <div className="space-y-4 pt-2 border-t border-white/[0.08]">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">View Floor (Median)</span>
                  <span className="text-lg font-black text-white tabular-nums">{scoutResult.median_label}</span>
                </div>
                <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">View Ceiling (Peak)</span>
                  <span className="text-lg font-black text-emerald-400 tabular-nums">{scoutResult.ceiling_label}</span>
                </div>
                <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">Breakouts (3x+)</span>
                  <span className="text-lg font-black text-amber-400 tabular-nums">{scoutResult.breakout_count} found</span>
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">Breakouts / Live VPH</span>
                  <span className="text-lg font-black text-amber-400 tabular-nums">
                    {scoutResult.breakout_count} ({scoutResult.active_vph_breakouts ?? 0} active VPH)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">Top Archetype</span>
                  <span className="text-sm font-bold text-purple-300 truncate block mt-0.5">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 block">Archetype &amp; Gap</span>
                  <span className="text-xs font-bold text-purple-300 truncate block mt-0.5">
                    {scoutResult.detected_archetypes?.[0]?.archetype || "Direct Topic"}
                  </span>
                  {scoutResult.recommended_duration_tier && (
                    <span className="text-[9px] font-mono text-cyan-300 truncate block mt-0.5">
                      {scoutResult.recommended_duration_tier.replace(/_/g, " ")}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-purple-950/25 border border-purple-500/25 text-xs text-zinc-200 leading-relaxed">
                <strong className="text-purple-300 font-mono uppercase text-[10px] mr-2">Way In Strategy:</strong>
                {scoutResult.way_in_strategy}
              <div className="p-3.5 rounded-xl bg-purple-950/25 border border-purple-500/25 text-xs text-zinc-200 leading-relaxed flex flex-col gap-1">
                <div>
                  <strong className="text-purple-300 font-mono uppercase text-[10px] mr-2">Way In Strategy:</strong>
                  {scoutResult.way_in_strategy}
                </div>
                {scoutResult.keyword_supply_gap && (
                  <div className="text-[10px] font-mono text-cyan-300">
                    Signal: {scoutResult.keyword_supply_gap.replace(/_/g, " ")}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                {scoutResult.candidates.map((cand) => (
                  <div key={cand.id} className="p-3 rounded-xl bg-black/45 border border-white/[0.07] hover:border-purple-500/35 flex items-center justify-between gap-2.5 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      {cand.thumbnail && (
                        <img src={cand.thumbnail} alt={cand.title} className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{cand.title}</p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-[10px] font-mono text-zinc-400">{cand.views} • {cand.duration}</span>
                          <span className="text-[10px] font-mono text-zinc-400">
                            {cand.views} • {cand.duration} {cand.age_label ? `• ${cand.age_label}` : ""}
                          </span>
                          {cand.is_breakout && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[9px] font-extrabold">
                              🔥 {cand.outlier_multiplier}x
                            </span>
                          )}
                          {cand.vph !== null && cand.vph !== undefined && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold tabular-nums ${
                                cand.vph >= 50
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : cand.vph >= 10
                                  ? "bg-cyan-500/15 text-cyan-300"
                                  : "bg-white/[0.06] text-zinc-400"
                              }`}
                            >
                              ⚡ {cand.vph} VPH
                            </span>
                          )}
                          {cand.archetype && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 font-mono text-[9px]">
                              {cand.archetype}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAutoCreateVideo(cand, {
                          whisperModel: whisperModel !== "auto" ? whisperModel : undefined,
                          language: whisperLanguage !== "auto" ? whisperLanguage : undefined,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-200 text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      Auto-Curate
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center rounded-xl border border-dashed border-white/[0.1] text-xs text-zinc-400">
              Enter a topic or click any quick seed above to inspect real YouTube outlier performance before clipping.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DIRECT EPISODE URL / DISK INGESTION */}
      {activeTab === "INGEST" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-4">
            <div>
              <h2 className="text-sm font-bold text-white font-sora">Ingest YouTube Watch URL or Local Disk MP4</h2>
              <p className="text-[11px] text-zinc-400">
                Directly synthesize Shorts → <strong className="text-emerald-400">{activeCreator?.shorts_channel?.handle || "@shorts"}</strong> &amp; Masterclasses →{" "}
                <strong className="text-cyan-400">{activeCreator?.clips_channel?.handle || "@clips"}</strong>.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="ingest-source-url" className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
                  Video URL or Disk File Path
                </label>
                <input
                  id="ingest-source-url"
                  name="ingest-source-url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or local .mp4 path"
                  className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ingest-title-override" className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
                    Episode Title (Optional)
                  </label>
                  <input
                    id="ingest-title-override"
                    name="ingest-title-override"
                    value={titleOverride}
                    onChange={(e) => setTitleOverride(e.target.value)}
                    placeholder="Auto-detected from YouTube"
                    className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label htmlFor="ingest-guest-override" className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
                    Guest Name (Optional)
                  </label>
                  <input
                    id="ingest-guest-override"
                    name="ingest-guest-override"
                    value={guestOverride}
                    onChange={(e) => setGuestOverride(e.target.value)}
                    placeholder="e.g. Sam Altman, Katt Williams"
                    className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 flex-wrap pt-1">
                <div className="flex items-center gap-2">
                  <label htmlFor="ingest-whisper-model" className="text-[10px] font-mono text-zinc-400 uppercase">
                    Whisper Engine
                  </label>
                  <select
                    id="ingest-whisper-model"
                    name="ingest-whisper-model"
                    value={whisperModel}
                    onChange={(e) => setWhisperModel(e.target.value)}
                    className="h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none cursor-pointer"
                  >
                    <option value="auto">Auto (Best Available)</option>
                    <option value="small">Small (Multilingual)</option>
                    <option value="small.en">Small.en (English-only)</option>
                    <option value="tiny.en">Tiny.en (Fast)</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="ingest-whisper-language" className="text-[10px] font-mono text-zinc-400 uppercase">
                    Language
                  </label>
                  <select
                    id="ingest-whisper-language"
                    name="ingest-whisper-language"
                    value={whisperLanguage}
                    onChange={(e) => setWhisperLanguage(e.target.value)}
                    className="h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none cursor-pointer"
                  >
                    <option value="auto">Auto-Detect</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi / Hinglish</option>
                    <option value="es">Spanish</option>
                    <option value="pt">Portuguese</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
              <span className="text-[11px] text-zinc-400 font-mono">
                Whisper Transcription → Reference Match → Dual Streams
              </span>
              <button
                type="button"
                disabled={ingesting}
                onClick={async () => {
                  await onIngestUrlOrPath({
                    source: urlInput.trim(),
                    title: titleOverride.trim() || undefined,
                    guest: guestOverride.trim() || undefined,
                    whisperModel: whisperModel !== "auto" ? whisperModel : undefined,
                    language: whisperLanguage !== "auto" ? whisperLanguage : undefined,
                  });
                  setUrlInput("");
                }}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs flex items-center gap-1.5 disabled:opacity-50 active:scale-[0.98] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                {ingesting ? "Triggering..." : "Auto-Curate Dual Streams"}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white font-sora">Local Disk MP4 Files</h3>
              <span className="text-[11px] font-mono text-zinc-400">{discoveredVideos.length} detected</span>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {discoveredVideos.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-white/[0.08] text-xs text-zinc-400">
                  No local MP4 files found in configured download folders.
                </div>
              ) : (
                discoveredVideos.slice(0, 8).map((lv) => (
                  <div
                    key={lv.path}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-200 truncate">{lv.filename}</p>
                      <p className="text-[10px] font-mono text-zinc-400 tabular-nums">Local MP4 • {lv.size_mb} MB</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onIngestUrlOrPath({ source: lv.path, title: lv.filename.replace(/\.mp4$/i, "") })}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      Ingest Disk
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
