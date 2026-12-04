"use client";

import { useMemo, useState } from "react";
import { CreatorProfile, EpisodeSummary, PodcastClip, StreamTab } from "./types";
import { resolveCreatorColors } from "./constants";

interface FleetNavigatorProps {
  streamTab: StreamTab;
  onStreamTabChange: (tab: StreamTab) => void;
  activeCreator: CreatorProfile | null;
  episodes: EpisodeSummary[];
  activeEpisodeId: string;
  onSwitchEpisode: (id: string) => void;
  shorts: PodcastClip[];
  longClips: PodcastClip[];
  selectedClip: PodcastClip | null;
  onSelectClip: (clip: PodcastClip) => void;
  onOpenIngest: () => void;
}

export function FleetNavigator({
  streamTab,
  onStreamTabChange,
  activeCreator,
  episodes,
  activeEpisodeId,
  onSwitchEpisode,
  shorts,
  longClips,
  selectedClip,
  onSelectClip,
  onOpenIngest,
}: FleetNavigatorProps) {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"ALL" | "READY" | "TOP_VRS">("ALL");
  const [sortMode, setSortMode] = useState<"DEFAULT" | "VRS" | "DURATION">("DEFAULT");

  const activeList = streamTab === "SHORTS" ? shorts : longClips;
  const shortsDestName = activeCreator?.shorts_channel?.name || `${activeCreator?.id || "creator"}_shorts`;
  const clipsDestName = activeCreator?.clips_channel?.name || `${activeCreator?.id || "creator"}_clips`;
  const brandColors = resolveCreatorColors(activeCreator?.brand_colors, activeCreator?.style_preset);

  const filteredClips = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activeList.filter((item) => {
      if (filterMode === "READY" && !item.is_rendered) return false;
      if (filterMode === "TOP_VRS" && (item.vrs_score || 0) < 80) return false;
      if (!q) return true;
      const haystack = `${item.title || ""} ${item.title_primary || ""} ${item.opening_quote || ""} ${item.topic || ""} ${item.banner || ""} ${item.hook || ""}`.toLowerCase();
      return haystack.includes(q);
    });

    if (sortMode === "VRS") {
      return [...list].sort((a, b) => (b.vrs_score || 0) - (a.vrs_score || 0));
    }
    if (sortMode === "DURATION") {
      return [...list].sort((a, b) => (b.duration_sec || b.duration || 0) - (a.duration_sec || a.duration || 0));
    }
    return list;
  }, [activeList, search, filterMode, sortMode]);

  const renderedCount = activeList.filter((c) => c.is_rendered).length;

  return (
    <aside className="w-full lg:w-[340px] xl:w-[376px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#0D0E13] flex flex-col min-h-0 max-h-[420px] lg:max-h-none">
      {/* Episode Switcher & Stream Selector */}
      <div className="p-3 border-b border-white/[0.08] space-y-2.5 bg-[#0F1017]">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="studio-episode-select"
            className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400"
          >
            Source Episode
          </label>
          <button
            type="button"
            onClick={onOpenIngest}
            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold flex items-center gap-1 transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[13px]">add_circle</span>
            Ingest URL / File
          </button>
        </div>

        <select
          id="studio-episode-select"
          name="studio-episode-select"
          aria-label="Active Source Episode"
          value={activeEpisodeId || ""}
          onChange={(e) => onSwitchEpisode(e.target.value)}
          className="w-full h-9 px-2.5 rounded-xl bg-[#141620] border border-white/[0.1] text-xs font-semibold text-white outline-none focus:border-cyan-400 cursor-pointer"
        >
          {episodes.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.host ? `[${ep.host}] ` : ""}{ep.title} ({ep.duration_formatted})
            </option>
          ))}
        </select>

        {/* Dual-Stream Output Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/45 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => onStreamTabChange("SHORTS")}
            className={`px-2.5 py-2 rounded-lg text-left transition-all duration-150 active:scale-[0.98] cursor-pointer ${
              streamTab === "SHORTS"
                ? "bg-emerald-500/15 border border-emerald-500/40 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold flex items-center gap-1">
                <span className="text-emerald-400">⚡</span> 9:16 Shorts
              </span>
              <span className="text-[11px] font-mono text-emerald-400 font-bold tabular-nums">{shorts.length}</span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">→ {shortsDestName}</div>
          </button>

          <button
            type="button"
            onClick={() => onStreamTabChange("LONG_CLIPS")}
            className={`px-2.5 py-2 rounded-lg text-left transition-all duration-150 active:scale-[0.98] cursor-pointer ${
              streamTab === "LONG_CLIPS"
                ? "bg-cyan-500/15 border border-cyan-500/40 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold flex items-center gap-1">
                <span className="text-cyan-400">🎬</span> 16:9 Clips
              </span>
              <span className="text-[11px] font-mono text-cyan-400 font-bold tabular-nums">{longClips.length}</span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">→ {clipsDestName}</div>
          </button>
        </div>
      </div>

      {/* Search + Quick Filters */}
      <div className="px-3 py-2.5 border-b border-white/[0.06] space-y-2 bg-[#0B0C11]">
        <div className="relative">
          <span className="material-symbols-outlined text-[15px] text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            id="studio-clip-search"
            name="studio-clip-search"
            aria-label={`Search ${streamTab === "SHORTS" ? "viral shorts" : "masterclasses"}`}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${streamTab === "SHORTS" ? "shorts & hooks" : "masterclasses"}...`}
            className="w-full h-8 pl-8 pr-7 rounded-lg bg-[#141620] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400/60"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear clip search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px]">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "ALL", label: `All (${activeList.length})` },
                { id: "READY", label: `Ready (${renderedCount})` },
                { id: "TOP_VRS", label: "80+ VRS" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                  filterMode === f.id
                    ? "bg-white/12 text-white border border-white/10"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            id="studio-clip-sort"
            name="studio-clip-sort"
            aria-label="Sort curated clips"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as any)}
            className="h-6 bg-[#141620] border border-white/[0.08] rounded-md px-1.5 text-[10px] text-zinc-300 font-mono outline-none cursor-pointer"
          >
            <option value="DEFAULT">Order</option>
            <option value="VRS">Top VRS</option>
            <option value="DURATION">Length</option>
          </select>
        </div>
      </div>

      {/* Scrollable Clip Feed */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {filteredClips.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-white/[0.08] text-xs text-zinc-400 space-y-2">
            <span className="material-symbols-outlined text-3xl text-zinc-600">movie_off</span>
            <p>No clips match this filter.</p>
          </div>
        ) : (
          filteredClips.map((clip, idx) => {
            const isSelected = selectedClip?.id === clip.id;
            const titleText = clip.title_primary || clip.title || clip.topic || clip.id;
            const durSec = clip.duration_sec || clip.duration || 0;
            const durLabel = clip.duration_formatted || (durSec > 0 ? `${Math.round(durSec)}s` : "Ready");
            const vrs = clip.vrs_score || 80;
            const indexLabel = String(idx + 1).padStart(2, "0");

            return (
              <button
                key={clip.id}
                type="button"
                onClick={() => onSelectClip(clip)}
                style={
                  isSelected
                    ? {
                        borderColor: `${brandColors.accent}66`,
                        boxShadow: `0 0 22px ${brandColors.accent}18`,
                      }
                    : undefined
                }
                className={`w-full p-2.5 rounded-2xl border text-left transition-all duration-150 active:scale-[0.99] flex gap-3 group cursor-pointer ${
                  isSelected
                    ? streamTab === "SHORTS"
                      ? "bg-emerald-500/[0.09]"
                      : "bg-cyan-500/[0.09]"
                    : "bg-[#13151D] border-white/[0.07] hover:border-white/[0.16] hover:bg-[#171A24]"
                }`}
              >
                {/* Aspect Thumbnail */}
                <div
                  className={`relative shrink-0 rounded-xl overflow-hidden bg-black border border-white/10 ${
                    streamTab === "SHORTS" ? "w-12 h-20" : "w-20 h-14 self-center"
                  }`}
                >
                  {clip.thumbnail_url ? (
                    <img
                      src={clip.thumbnail_url}
                      alt={titleText}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-600">
                      <span className="material-symbols-outlined text-[18px]">
                        {streamTab === "SHORTS" ? "bolt" : "movie"}
                      </span>
                    </div>
                  )}
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-mono text-white font-bold tabular-nums">
                    {durLabel}
                  </span>
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-mono text-zinc-400 font-bold tabular-nums">#{indexLabel}</span>
                      <div className="flex items-center gap-1">
                        {clip.has_split && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[9px] font-bold">
                            SPLIT
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border tabular-nums ${
                            vrs >= 85
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/35"
                              : "bg-white/[0.06] text-zinc-300 border-white/10"
                          }`}
                        >
                          🔥 {vrs} VRS
                        </span>
                      </div>
                    </div>

                    <p className="text-xs font-bold text-white line-clamp-2 leading-snug">{titleText}</p>
                    {clip.opening_quote && (
                      <p className="text-[10px] text-zinc-400 italic truncate">&ldquo;{clip.opening_quote}&rdquo;</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span
                      className={`text-[10px] font-mono font-bold flex items-center gap-1 tabular-nums ${
                        clip.is_rendered ? "text-emerald-400" : "text-amber-400"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${clip.is_rendered ? "bg-emerald-400" : "bg-amber-400"}`} />
                      {clip.is_rendered ? `${clip.size_mb || 0} MB MP4` : "Pending Render"}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 truncate max-w-[115px] tabular-nums">
                      {clip.timecode_label || clip.banner || clip.theme || clip.topic || ""}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
