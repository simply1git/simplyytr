"use client";

import { CreatorProfile, EpisodeSummary, PodcastClip, LearnedStyleProfile, EngineTelemetry, YouTubeAuthStatus } from "./types";

interface DistributionMatrixViewProps {
  activeCreator: CreatorProfile | null;
  podcastTitle: string;
  guest: string;
  duration: string;
  totalWords: number;
  capcutDraftsCount: number;
  episodes: EpisodeSummary[];
  activeEpisodeId: string;
  onSwitchEpisode: (id: string) => void;
  shorts: PodcastClip[];
  longClips: PodcastClip[];
  onOpenClipInStudio: (clip: PodcastClip) => void;
  onRenderLongClip: (clipId: string) => void;
  learnedStyle?: LearnedStyleProfile | null;
  engineTelemetry?: EngineTelemetry | null;
  youtubeAuth?: YouTubeAuthStatus;
}

export function DistributionMatrixView({
  activeCreator,
  podcastTitle,
  guest,
  duration,
  totalWords,
  capcutDraftsCount,
  episodes,
  activeEpisodeId,
  onSwitchEpisode,
  shorts,
  longClips,
  onOpenClipInStudio,
  onRenderLongClip,
  learnedStyle,
  engineTelemetry,
  youtubeAuth,
}: DistributionMatrixViewProps) {
  const shortsChannelName = activeCreator?.shorts_channel?.name || `${activeCreator?.id || "creator"}_shorts`;
  const shortsHandle = activeCreator?.shorts_channel?.handle || `@${shortsChannelName}`;
  const clipsChannelName = activeCreator?.clips_channel?.name || `${activeCreator?.id || "creator"}_clips`;
  const clipsHandle = activeCreator?.clips_channel?.handle || `@${clipsChannelName}`;

  const renderedShorts = shorts.filter((s) => s.is_rendered).length;
  const renderedLongs = longClips.filter((c) => c.is_rendered).length;
  const shortsPct = shorts.length > 0 ? Math.round((renderedShorts / shorts.length) * 100) : 0;
  const longsPct = longClips.length > 0 ? Math.round((renderedLongs / longClips.length) * 100) : 0;

  const refItems = [
    ...(learnedStyle?.edited_shorts_found || []).slice(0, 2),
    ...(learnedStyle?.edited_clips_found || []).slice(0, 2),
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-7xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sora tracking-tight flex items-center gap-2.5">
            <span className="material-symbols-outlined text-cyan-400 text-[26px]">hub</span>
            Dual-Channel Distribution Matrix
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Readiness, retention telemetry, and reference learning across{" "}
            <strong className="text-emerald-400">{shortsHandle}</strong> and{" "}
            <strong className="text-cyan-400">{clipsHandle}</strong>.
          </p>
        </div>

        <select
          id="matrix-episode-select"
          name="matrix-episode-select"
          aria-label="Select Episode in Distribution Matrix"
          value={activeEpisodeId || ""}
          onChange={(e) => onSwitchEpisode(e.target.value)}
          className="h-9 px-3 rounded-xl bg-[#13151D] border border-white/[0.1] text-xs font-semibold text-white outline-none max-w-sm cursor-pointer"
        >
          {episodes.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.host ? `[${ep.host}] ` : ""}{ep.title}
            </option>
          ))}
        </select>
      </div>

      {/* Measured KPI Cards with Readiness Progress Bars */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Source Episode</p>
          <p className="text-2xl font-black mt-1 tabular-nums text-white">{duration}</p>
          <p className="text-[11px] text-zinc-400 truncate mt-1">{guest} • {totalWords.toLocaleString()} words</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Stream A Ready</p>
            <span className="text-[10px] font-mono text-emerald-400 font-bold tabular-nums">{shortsPct}%</span>
          </div>
          <p className="text-2xl font-black mt-1 tabular-nums text-emerald-400">{renderedShorts} / {shorts.length}</p>
          <div className="h-1.5 rounded-full bg-black/60 mt-2 overflow-hidden">
            <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${shortsPct}%` }} />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Stream B Ready</p>
            <span className="text-[10px] font-mono text-cyan-400 font-bold tabular-nums">{longsPct}%</span>
          </div>
          <p className="text-2xl font-black mt-1 tabular-nums text-cyan-400">{renderedLongs} / {longClips.length}</p>
          <div className="h-1.5 rounded-full bg-black/60 mt-2 overflow-hidden">
            <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${longsPct}%` }} />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Split Cams Built</p>
          <p className="text-2xl font-black mt-1 tabular-nums text-purple-400">{shorts.filter((s) => s.has_split).length}</p>
          <p className="text-[11px] text-zinc-400 truncate mt-1">50/50 Dual-Speaker</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">CapCut Drafts</p>
          <p className="text-2xl font-black mt-1 tabular-nums text-amber-400">{capcutDraftsCount}</p>
          <p className="text-[11px] text-zinc-400 truncate mt-1">Synced Timelines</p>
        </div>
      </div>

      {/* Mother Episode Attribution */}
      <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-mono uppercase text-zinc-400 block">Mother Episode Title</span>
          <p className="text-sm font-bold text-white truncate">{podcastTitle}</p>
        </div>
        <span className="px-3 py-1 rounded-xl bg-white/[0.06] border border-white/[0.08] text-zinc-200 font-mono text-xs shrink-0">
          Creator: {activeCreator?.name || "Active Profile"}
        </span>
      </div>

      {/* Reference Blueprint & Engine Telemetry */}
      <div className="p-5 rounded-2xl bg-[#11131A] border border-purple-500/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
            <span className="material-symbols-outlined text-purple-400 text-[18px]">psychology</span>
            Reference Blueprint &amp; Engine Telemetry
          </h2>
          {youtubeAuth && (
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${youtubeAuth.oauthConfigured ? "bg-emerald-400" : "bg-zinc-500"}`} />
              <span className="text-[11px] font-mono text-zinc-300">
                OAuth: {youtubeAuth.oauthConfigured ? youtubeAuth.connectedChannelName || "Ready" : "Not Connected"}
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-bold ${youtubeAuth.autoPublishOnline ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                Auto-Publish: {youtubeAuth.autoPublishOnline ? "24/7 ON" : "OFF"}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
            <p className="text-[9px] font-mono uppercase text-zinc-400">Whisper Engine</p>
            <p className="text-xs font-bold text-purple-300 mt-0.5">{engineTelemetry?.whisper_model || "auto"}</p>
          </div>
          <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
            <p className="text-[9px] font-mono uppercase text-zinc-400">Detected Language</p>
            <p className="text-xs font-bold text-cyan-300 mt-0.5">{engineTelemetry?.detected_language || "auto"}</p>
          </div>
          <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
            <p className="text-[9px] font-mono uppercase text-zinc-400">Layout Learned</p>
            <p className="text-xs font-bold text-emerald-300 mt-0.5">{learnedStyle?.learned_layout || "LETTERBOX_HOOK_TOP"}</p>
          </div>
          <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
            <p className="text-[9px] font-mono uppercase text-zinc-400">Intro Skip</p>
            <p className="text-xs font-bold text-amber-300 mt-0.5 tabular-nums">
              {learnedStyle?.clean_body_start_sec ? `${Math.round(learnedStyle.clean_body_start_sec)}s` : "0s"}
            </p>
          </div>
        </div>

        {refItems.length > 0 && (
          <div className="space-y-2">
            <span className="text-[10px] font-mono uppercase text-zinc-400 block">
              Studied Reference Benchmarks ({learnedStyle?.edited_shorts_found?.length || 0} shorts • {learnedStyle?.edited_clips_found?.length || 0} clips)
            </span>
            <div className="flex flex-wrap gap-2">
              {refItems.map((ref, idx) => (
                <a
                  key={idx}
                  href={ref.url || "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-black/50 hover:bg-purple-500/15 border border-white/[0.08] hover:border-purple-500/35 text-[11px] text-zinc-300 hover:text-white flex items-center gap-1.5 max-w-xs truncate transition-colors"
                >
                  <span className="material-symbols-outlined text-[13px] text-purple-400">open_in_new</span>
                  <span className="truncate">{ref.title || ref.id}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Side-by-Side Fleet Readiness */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Stream A: Shorts */}
        <div className="p-5 rounded-2xl bg-[#11131A] border border-emerald-500/25 space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div>
              <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
                <span className="text-emerald-400">⚡</span> Stream A: 9:16 Viral Shorts → {shortsChannelName}
              </h2>
              <p className="text-[11px] font-mono text-zinc-400">
                Watermark: {activeCreator?.shorts_channel?.watermark || "STUDIO // SHORTS"}
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 font-mono text-[11px] font-bold">
              {shortsHandle}
            </span>
          </div>

          <div className="space-y-2.5">
            {shorts.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-black/45 border border-white/[0.07] hover:border-white/[0.15] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-white truncate">{s.title || s.banner || s.id}</p>
                  {s.opening_quote && (
                    <p className="text-[10px] text-zinc-400 italic truncate">&ldquo;{s.opening_quote}&rdquo;</p>
                  )}
                  <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                    <span className="text-amber-300 font-bold">🔥 {s.vrs_score || 80} VRS</span>
                    <span>• {s.duration || 35}s</span>
                    <span>• {s.is_rendered ? `${s.size_mb || 0} MB` : "Pending"}</span>
                    {s.srt_url && <span className="text-cyan-400">• SRT</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenClipInStudio(s)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Open
                  </button>
                  {s.download_url && (
                    <a
                      href={s.download_url}
                      download
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold"
                    >
                      MP4
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stream B: Long Broadcast Clips */}
        <div className="p-5 rounded-2xl bg-[#11131A] border border-cyan-500/25 space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div>
              <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
                <span className="text-cyan-400">🎬</span> Stream B: 16:9 Masterclasses → {clipsChannelName}
              </h2>
              <p className="text-[11px] font-mono text-zinc-400">
                Watermark: {activeCreator?.clips_channel?.watermark || "STUDIO // CLIPS"}
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-400 font-mono text-[11px] font-bold">
              {clipsHandle}
            </span>
          </div>

          <div className="space-y-2.5">
            {longClips.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-xl bg-black/45 border border-white/[0.07] hover:border-white/[0.15] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-white truncate">{c.title_primary || c.topic || c.id}</p>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                    <span>{c.duration_formatted || "Masterclass"}</span>
                    <span>• {c.chapters?.length || 0} chapters</span>
                    <span>• {c.is_rendered ? `${c.size_mb || 0} MB` : "Unrendered"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenClipInStudio(c)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Open
                  </button>
                  {c.download_url ? (
                    <a
                      href={c.download_url}
                      download
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[11px] font-bold"
                    >
                      MP4
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRenderLongClip(c.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-[11px] font-bold cursor-pointer"
                    >
                      Render 16:9
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
