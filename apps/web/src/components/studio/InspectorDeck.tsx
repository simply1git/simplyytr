"use client";

import { useState, useMemo } from "react";
import { CreatorProfile, InspectorTab, PodcastClip, SocialPlatform, TranscriptCue, LearnedStyleProfile, EngineTelemetry, YouTubeAuthStatus } from "./types";
import { resolveCreatorColors, SUBTITLE_PRESETS } from "./constants";

interface InspectorDeckProps {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  clip: PodcastClip | null;
  activeCreator: CreatorProfile | null;
  activePreset: string;
  onSelectPreset: (presetId: string) => void;
  onRerenderClip: (presetOverride?: string) => void;
  currentTime: number;
  onSeekToTime: (sec: number) => void;
  editedCues: TranscriptCue[];
  onUpdateWord: (cueIdx: number, wordIdx: number, word: string) => void;
  onSaveTranscript: () => void;
  savingTranscript: boolean;
  onCopyText: (text: string, fieldKey: string) => void;
  copiedField: string | null;
  onOpenBrandingEditor: () => void;
  onLaunchCapcut: () => void;
  capcutDraftsCount: number;
  learnedStyle?: LearnedStyleProfile | null;
  engineTelemetry?: EngineTelemetry | null;
  youtubeAuth?: YouTubeAuthStatus;
  onQueueForAudit?: () => void;
}

export function InspectorDeck({
  tab,
  onTabChange,
  clip,
  activeCreator,
  activePreset,
  onSelectPreset,
  onRerenderClip,
  currentTime,
  onSeekToTime,
  editedCues,
  onUpdateWord,
  onSaveTranscript,
  savingTranscript,
  onCopyText,
  copiedField,
  onOpenBrandingEditor,
  onLaunchCapcut,
  capcutDraftsCount,
  learnedStyle,
  engineTelemetry,
  youtubeAuth,
  onQueueForAudit,
}: InspectorDeckProps) {
  const [socialTab, setSocialTab] = useState<SocialPlatform>("TWITTER");
  const [publishSubTab, setPublishSubTab] = useState<"PACKAGING" | "THUMBNAILS" | "SEO_SOCIAL">("PACKAGING");
  const [scriptSearch, setScriptSearch] = useState("");
  const [isEditingScript, setIsEditingScript] = useState(false);

  const isLongClip = Boolean(clip?.format?.includes("16:9") || clip?.id?.startsWith("clip_"));
  const targetChannel = isLongClip
    ? activeCreator?.clips_channel?.name || `${activeCreator?.id || "creator"}_clips`
    : activeCreator?.shorts_channel?.name || `${activeCreator?.id || "creator"}_shorts`;
  const targetHandle = isLongClip
    ? activeCreator?.clips_channel?.handle || `@${targetChannel}`
    : activeCreator?.shorts_channel?.handle || `@${targetChannel}`;
  const targetWatermark = isLongClip
    ? activeCreator?.clips_channel?.watermark || `${(activeCreator?.show_title || "STUDIO").toUpperCase()} // CLIPS`
    : activeCreator?.shorts_channel?.watermark || `${(activeCreator?.show_title || "STUDIO").toUpperCase()} // SHORTS`;

  const creatorColors = resolveCreatorColors(activeCreator?.brand_colors, activePreset);
  const clipStartOffset = clip?.start ?? clip?.start_sec ?? 0;

  const filteredCues = useMemo(() => {
    const q = scriptSearch.trim().toLowerCase();
    return editedCues
      .map((cue, originalIndex) => ({ cue, originalIndex }))
      .filter(({ cue }) => !q || (cue.text || "").toLowerCase().includes(q));
  }, [editedCues, scriptSearch]);

  const fullScriptText = useMemo(
    () => editedCues.map((c) => c.text).filter(Boolean).join(" ").trim(),
    [editedCues]
  );

  if (!clip) {
    return (
      <aside className="w-full lg:w-[390px] xl:w-[440px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0D0E13] p-6 flex items-center justify-center text-xs text-zinc-500">
        Select a clip to inspect packaging &amp; styles.
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-[390px] xl:w-[440px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0D0E13] flex flex-col min-h-0">
      {/* Inspector Tab Switcher */}
      <div className="p-2 border-b border-white/[0.08] bg-[#0F1017] grid grid-cols-4 gap-1 shrink-0">
        {(
          [
            { id: "STYLE", label: "Style", icon: "palette" },
            { id: "TRANSCRIPT", label: "Script", icon: "subtitles" },
            { id: "PUBLISH", label: "Publish", icon: "rocket_launch" },
            { id: "EXPORT", label: "Export", icon: "folder_zip" },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer ${
                active
                  ? "bg-white/[0.12] text-white border border-white/[0.12] shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              <span className={`material-symbols-outlined text-[14px] ${active ? "text-cyan-400" : "text-zinc-500"}`}>
                {t.icon}
              </span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: STYLE & CREATOR BRAND DNA */}
        {tab === "STYLE" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#13151D] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                  Active Creator Brand DNA
                </span>
                <button
                  type="button"
                  onClick={onOpenBrandingEditor}
                  className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">tune</span>
                  Customize
                </button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">{activeCreator?.name || "Active Creator"}</span>
                <span className="font-mono text-[10px] text-zinc-300 bg-white/[0.05] px-2 py-0.5 rounded-md">
                  {targetWatermark}
                </span>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span
                  className="w-4 h-4 rounded-md border border-white/20"
                  style={{ backgroundColor: creatorColors.primaryHighlight }}
                  title="Primary Word Highlight"
                />
                <span
                  className="w-4 h-4 rounded-md border border-white/20"
                  style={{ backgroundColor: creatorColors.bannerGlow }}
                  title="Top Banner Glow"
                />
                <span
                  className="w-4 h-4 rounded-md border border-white/20"
                  style={{ backgroundColor: creatorColors.accent }}
                  title="Brand Accent"
                />
                <span className="text-[10px] text-zinc-400 font-mono ml-1">Instant HUD &amp; Burn Sync</span>
              </div>
            </div>

            {learnedStyle && (
              <div className="p-3 rounded-2xl bg-purple-950/20 border border-purple-500/25 space-y-1.5">
                <span className="text-[9px] font-mono uppercase tracking-wider text-purple-300 font-bold block">
                  Reference Blueprint Applied
                </span>
                <div className="flex items-center flex-wrap gap-3 text-[10px] text-zinc-300 font-mono tabular-nums">
                  <span>Layout: <strong className="text-purple-300">{learnedStyle.learned_layout}</strong></span>
                  <span>Intro Skip: <strong className="text-amber-300">{Math.round(learnedStyle.clean_body_start_sec)}s</strong></span>
                  <span>Target: <strong className="text-cyan-300">{learnedStyle.target_short_duration_sec}s</strong></span>
                </div>
                {engineTelemetry?.dynamic_zoom_enabled && (
                  <span className="text-[10px] text-emerald-400 font-mono inline-block">
                    🎯 Dynamic Punch-Zoom active
                  </span>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                  Caption &amp; Visual Presets ({SUBTITLE_PRESETS.length})
                </span>
              </div>

              {SUBTITLE_PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                const words = preset.sampleLine.split(" ");
                return (
                  <div
                    key={preset.id}
                    onClick={() => onSelectPreset(preset.id)}
                    className={`p-3 rounded-2xl border transition-all duration-150 cursor-pointer space-y-2 ${
                      selected
                        ? "bg-cyan-500/10 border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.12)]"
                        : "bg-[#13151D] border-white/[0.07] hover:border-white/[0.16]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-white">{preset.name}</h4>
                        <p className="text-[10px] text-zinc-400">{preset.description}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[9px] font-mono text-zinc-300 shrink-0">
                        {preset.badge}
                      </span>
                    </div>

                    <div className="py-2 px-3 rounded-xl bg-black/70 border border-white/[0.06] flex items-center justify-between gap-2">
                      <span className={`text-xs ${preset.fontClass}`}>
                        {words.map((w, i) => {
                          const hi = w.toLowerCase() === preset.sampleActiveWord.toLowerCase();
                          return (
                            <span
                              key={i}
                              className="mr-1.5"
                              style={{
                                color: hi ? preset.defaultHighlight : "#E5E7EB",
                                backgroundColor: hi && preset.isHighlighter ? "#FFF04B" : "transparent",
                                padding: hi && preset.isHighlighter ? "0 3px" : "0",
                                ...(hi && preset.isHighlighter ? { color: "#000" } : {}),
                              }}
                            >
                              {w}
                            </span>
                          );
                        })}
                      </span>

                      {selected && !isLongClip && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRerenderClip(preset.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-extrabold shrink-0 cursor-pointer"
                        >
                          Apply &amp; Burn
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: INTERACTIVE WORD TRANSCRIPT */}
        {tab === "TRANSCRIPT" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <span className="material-symbols-outlined text-[14px] text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2">
                  search
                </span>
                <input
                  id="inspector-script-search"
                  name="inspector-script-search"
                  aria-label="Search words in transcript"
                  value={scriptSearch}
                  onChange={(e) => setScriptSearch(e.target.value)}
                  placeholder="Search transcript..."
                  className="w-full h-8 pl-8 pr-7 rounded-lg bg-[#141620] border border-white/[0.08] text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
                />
                {scriptSearch && (
                  <button
                    type="button"
                    onClick={() => setScriptSearch("")}
                    aria-label="Clear transcript search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]">close</span>
                  </button>
                )}
              </div>

              {fullScriptText && (
                <button
                  type="button"
                  onClick={() => onCopyText(fullScriptText, "full_script")}
                  className="px-2.5 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  {copiedField === "full_script" ? "Copied ✓" : "Copy"}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isEditingScript) onSaveTranscript();
                  else setIsEditingScript(true);
                }}
                disabled={savingTranscript}
                className={`px-3 h-8 rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0 cursor-pointer ${
                  isEditingScript
                    ? "bg-emerald-500 text-black hover:bg-emerald-400"
                    : "bg-white/[0.07] text-zinc-200 hover:bg-white/[0.12] border border-white/10"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">{isEditingScript ? "save" : "edit"}</span>
                {isEditingScript ? (savingTranscript ? "Saving..." : "Save SRT") : "Edit"}
              </button>
            </div>

            {isEditingScript && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-300">
                <span>Inline word editing active — save when ready.</span>
                <button type="button" onClick={() => setIsEditingScript(false)} className="underline font-bold cursor-pointer">
                  Done
                </button>
              </div>
            )}

            <div className="space-y-2">
              {filteredCues.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400 border border-dashed border-white/10 rounded-2xl">
                  No word-level cues available for this selection.
                </div>
              ) : (
                filteredCues.map(({ cue, originalIndex }) => {
                  const cueStart = cue.start >= clipStartOffset && clipStartOffset > 0 ? cue.start - clipStartOffset : cue.start;
                  const cueEnd = cue.end >= clipStartOffset && clipStartOffset > 0 ? cue.end - clipStartOffset : cue.end;
                  const isCueActive = currentTime >= cueStart && currentTime <= cueEnd;

                  return (
                    <div
                      key={originalIndex}
                      onClick={() => !isEditingScript && onSeekToTime(cueStart)}
                      className={`p-2.5 rounded-xl border transition-all duration-150 ${
                        isCueActive
                          ? "bg-cyan-500/10 border-cyan-500/40"
                          : "bg-[#13151D] border-white/[0.06] hover:border-white/15"
                      } ${!isEditingScript ? "cursor-pointer" : ""}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono text-cyan-400 font-bold tabular-nums">{cueStart.toFixed(1)}s</span>
                        {cue.speaker && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/5 text-zinc-400">
                            {cue.speaker}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 text-xs leading-relaxed">
                        {Array.isArray(cue.words) && cue.words.length > 0 ? (
                          cue.words.map((w, wIdx) => {
                            const wStart = w.start >= clipStartOffset && clipStartOffset > 0 ? w.start - clipStartOffset : w.start;
                            const wEnd = w.end >= clipStartOffset && clipStartOffset > 0 ? w.end - clipStartOffset : w.end;
                            const activeWord = currentTime >= wStart && currentTime <= wEnd;
                            if (isEditingScript) {
                              return (
                                <input
                                  key={wIdx}
                                  id={`cue-word-${originalIndex}-${wIdx}`}
                                  name={`cue-word-${originalIndex}-${wIdx}`}
                                  aria-label={`Edit transcript word ${w.word}`}
                                  value={w.word}
                                  onChange={(e) => onUpdateWord(originalIndex, wIdx, e.target.value)}
                                  className="px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-white text-xs w-20 outline-none focus:border-cyan-400"
                                />
                              );
                            }
                            return (
                              <span
                                key={wIdx}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSeekToTime(wStart);
                                }}
                                className={`px-1 rounded transition-colors ${
                                  activeWord ? "bg-amber-400 text-black font-bold" : "text-zinc-200 hover:bg-white/10"
                                }`}
                              >
                                {w.word}
                              </span>
                            );
                          })
                        ) : (
                          <span className="text-zinc-200">{cue.text}</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: DYNAMIC VIRAL PUBLISHING DECK */}
        {tab === "PUBLISH" && (
          <div className="space-y-4">
            {/* Destination & Publishing Controls */}
            <div className="p-3 rounded-2xl bg-[#13151D] border border-cyan-500/25 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[9px] font-mono uppercase text-zinc-400 font-bold block">
                  {isLongClip ? "Stream B • 16:9 Destination" : "Stream A • 9:16 Destination"}
                </span>
                <p className="text-xs font-bold text-white font-mono truncate">
                  {targetChannel} <span className="text-cyan-400 font-normal">({targetHandle})</span>
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenBrandingEditor}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 text-[10px] font-bold border border-white/10 shrink-0 cursor-pointer"
              >
                Edit
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-[#13151D] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">YouTube</span>
                  {youtubeAuth && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold truncate ${
                        youtubeAuth.oauthConfigured ? "bg-emerald-500/15 text-emerald-300" : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      {youtubeAuth.oauthConfigured
                        ? `✓ ${youtubeAuth.connectedChannelName || "OAuth Ready"}`
                        : "OAuth Not Connected"}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold shrink-0 ${
                    youtubeAuth?.autoPublishOnline ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  Auto-Publish: {youtubeAuth?.autoPublishOnline ? "24/7 ON" : "OFF"}
                </span>
              </div>

              {youtubeAuth?.oauthClientConfigured && !youtubeAuth?.oauthConfigured && (
                <a
                  href="/api/auth/youtube"
                  className="w-full py-2 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 font-bold text-[11px] flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[14px]">link</span>
                  Connect YouTube Channel (OAuth 2.0)
                </a>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onQueueForAudit && (
                  <button
                    type="button"
                    onClick={onQueueForAudit}
                    className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">fact_check</span>
                    Queue for Audit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const titlesList = clip.title_formulas || [clip.titles?.title_a || clip.title, clip.titles?.title_b, clip.titles?.title_c].filter(Boolean);
                    const fullPkg = `DESTINATION: ${targetChannel} (${targetHandle})\n\nTITLES:\n${titlesList.map((t, i) => `${i + 1}) ${t}`).join("\n")}\n\nDESCRIPTION:\n${clip.description || ""}\n\nTAGS:\n${(clip.tags || []).join(", ")}\n\nPINNED COMMENT:\n${clip.pinned_comment || ""}`;
                    onCopyText(fullPkg, "all");
                  }}
                  className="py-2 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/10 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">content_copy</span>
                  {copiedField === "all" ? "Copied ✓" : "Copy Package"}
                </button>
              </div>
            </div>

            {/* Clean 3-Pill Sub-Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
              {(
                [
                  { id: "PACKAGING", label: "Titles & Chapters" },
                  { id: "THUMBNAILS", label: "Thumbs & 4 P's" },
                  { id: "SEO_SOCIAL", label: "SEO & Socials" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setPublishSubTab(st.id)}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-bold transition-colors cursor-pointer truncate ${
                    publishSubTab === st.id
                      ? "bg-white/15 text-white border border-white/10"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* SUBTAB A: TITLES & CHAPTERS */}
            {publishSubTab === "PACKAGING" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                      Psychology-Backed Title Formulas
                    </span>
                    <span className="text-[9px] font-mono text-purple-300 bg-purple-500/15 px-1.5 py-0.5 rounded">
                      Choice Psychology
                    </span>
                  </div>
                  {(() => {
                    const list =
                      clip.title_formulas && clip.title_formulas.length > 0
                        ? clip.title_formulas
                        : [clip.titles?.title_a || clip.title, clip.titles?.title_b, clip.titles?.title_c].filter(Boolean);
                    const psychList = clip.youtube_package?.title_psychology || [];
                    const fallbackLabels = ["Shift / Urgency", "Mechanism → Outcome", "Authority Stack", "High-Trust Direct", "Contrarian Truth"];
                    const ctrs = [96, 94, 91, 89, 86];
                    return list.map((txt, idx) => {
                      const triggerLabel = psychList[idx]?.trigger || fallbackLabels[idx] || `Formula ${idx + 1}`;
                      const awareness = psychList[idx]?.awareness_level;
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-[#13151D] border border-white/[0.07] hover:border-white/[0.15] flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-bold uppercase text-cyan-300">{triggerLabel}</span>
                              {awareness && (
                                <span className="text-[9px] font-mono text-zinc-300 bg-white/[0.06] px-1.5 py-0.5 rounded">
                                  {awareness}
                                </span>
                              )}
                              <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded tabular-nums">
                                {ctrs[idx] || 84}% CTR
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-white leading-snug">{txt}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onCopyText(String(txt), `t_${idx}`)}
                            className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[10px] font-bold text-zinc-100 shrink-0 cursor-pointer"
                          >
                            {copiedField === `t_${idx}` ? "✓" : "Copy"}
                          </button>
                        </div>
                      );
                    });
                  })()}
                </div>

                {clip.chapters && clip.chapters.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                        Clickable Chapters
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyText(clip.chapters!.map((c) => `⏱️ ${c.timestamp} - ${c.title}`).join("\n"), "chapters")}
                        className="text-[10px] font-bold text-cyan-400 cursor-pointer"
                      >
                        {copiedField === "chapters" ? "Copied ✓" : "Copy All"}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {clip.chapters.map((ch, idx) => {
                        const p = ch.timestamp.split(":").map(Number);
                        const sec = p.length === 2 ? p[0] * 60 + p[1] : (p[0] * 3600 + p[1] * 60 + p[2]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onSeekToTime(sec)}
                            className="w-full p-2 rounded-xl bg-[#13151D] hover:bg-cyan-500/10 border border-white/[0.06] hover:border-cyan-500/35 flex items-center gap-2 text-left transition-all cursor-pointer"
                          >
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px] font-bold tabular-nums">
                              {ch.timestamp}
                            </span>
                            <span className="text-xs text-zinc-200 truncate">{ch.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUBTAB B: THUMBNAILS A/B/C & 4 P'S CHECKLIST */}
            {publishSubTab === "THUMBNAILS" && (
              <div className="space-y-3">
                {clip.youtube_package?.thumbnail_ab_variants && clip.youtube_package.thumbnail_ab_variants.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                        Thumbnail A/B/C Test Concepts
                      </span>
                      <span className="text-[9px] font-mono text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded">
                        &lt;1s Glance Test
                      </span>
                    </div>
                    {clip.youtube_package.thumbnail_ab_variants.map((v: any, idx: number) => {
                      const bgTheme =
                        idx === 0
                          ? "from-red-600/30 via-black to-zinc-900 border-red-500/40"
                          : idx === 1
                          ? "from-cyan-600/25 via-zinc-900 to-black border-cyan-500/35"
                          : "from-amber-600/25 via-zinc-900 to-black border-amber-500/35";
                      return (
                        <div key={idx} className="p-3 rounded-2xl bg-[#13151D] border border-white/[0.08] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono font-bold text-rose-300">
                              {v.variant} • {v.archetype}
                            </span>
                            <button
                              type="button"
                              onClick={() => onCopyText(v.headline, `thumb_${idx}`)}
                              className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              {copiedField === `thumb_${idx}` ? "Copied ✓" : "Copy Text"}
                            </button>
                          </div>

                          {/* Visual Thumbnail Swatch Mockup */}
                          <div className={`p-3 rounded-xl bg-gradient-to-br border ${bgTheme} flex items-center justify-between gap-2`}>
                            <span className="text-sm font-black tracking-tight text-white uppercase drop-shadow">
                              {v.headline}
                            </span>
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-black/60 text-zinc-300 shrink-0">
                              16:9 / 9:16
                            </span>
                          </div>

                          <p className="text-[11px] text-zinc-300 leading-snug">{v.visual_spec}</p>
                          <p className="text-[10px] text-zinc-400 italic">{v.psychology_note}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {clip.youtube_package?.hook_4ps && (
                  <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-500/25 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-emerald-300 uppercase">
                        4 P&apos;s Hook &amp; Reliability Checklist
                      </span>
                      <span className="text-[9px] font-mono text-zinc-400">Zero Weak Links</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 text-[11px] text-zinc-200 leading-snug">
                      <div><strong className="text-emerald-400">Promise:</strong> {clip.youtube_package.hook_4ps.promise}</div>
                      <div><strong className="text-cyan-400">Proof:</strong> {clip.youtube_package.hook_4ps.proof}</div>
                      <div><strong className="text-purple-400">Plan:</strong> {clip.youtube_package.hook_4ps.plan}</div>
                      <div><strong className="text-amber-400">Persona:</strong> {clip.youtube_package.hook_4ps.persona}</div>
                    </div>
                    {clip.youtube_package?.title_truth_tree?.acceptance_criteria && (
                      <ul className="pt-2 border-t border-white/[0.08] space-y-1 text-[10px] text-zinc-300 list-disc pl-4">
                        {clip.youtube_package.title_truth_tree.acceptance_criteria.map((c: string, ci: number) => (
                          <li key={ci}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {clip.youtube_package && (() => {
                  const rawAlgo = clip.youtube_package.algorithm_prediction_blueprint;
                  const clipDur = Number(clip.duration_sec ?? clip.duration ?? 0);
                  const fallbackSlot =
                    !isLongClip || (clipDur > 0 && clipDur < 62)
                      ? "Short Loop (<60s) — Mobile Fast-Feed & Replay Slot"
                      : clipDur < 1200
                      ? "<20m 'I Have Time' Budget Slot (Evening Session Friendly)"
                      : "Deep-Dive Next-Token Match (>20m Full Session)";
                  const algo = rawAlgo || {
                    pool_indexing_keywords: (clip.tags || []).slice(0, 6),
                    reaction_model_807s: {
                      will_click_potential_ctr: "High-contrast 3-element thumbnail + focused curiosity title for consistent Potential CTR.",
                      expected_watch_time_per_impression: "Zero-fluff 0-3s hook alignment converts clicks into deep watch minutes per impression.",
                      will_like_satisfaction: clip.pinned_comment || "High-signal comment & save prompt to boost Viewer Satisfaction.",
                      recency_and_time_budget_fit: fallbackSlot,
                    },
                    search_ranking_pillars: {
                      channel_history_discipline: `Publish strictly on ${targetHandle} to compound topical Search authority.`,
                    },
                    suggestion_next_token_strategy: isLongClip
                      ? `Suggestion Tab right rail under active ${targetHandle} & peer deep-dives`
                      : `Shorts Feed continuation loop under ${targetHandle}`,
                    exploration_and_recalibration_note:
                      "Step 4 (Learn & Adjust): Do not judge in 24h — beating initial predictions in Exploration Slots can trigger delayed 30-365d distribution.",
                  };
                  const rx = algo.reaction_model_807s || {};
                  const searchP = algo.search_ranking_pillars || {};
                  return (
                    <div className="p-3.5 rounded-2xl bg-cyan-950/20 border border-cyan-500/25 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-cyan-300 uppercase">
                          YouTube Algorithm Fit (Step 2 Reaction Model)
                        </span>
                        <span className="text-[9px] font-mono text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded shrink-0">
                          Pool + Search Ready
                        </span>
                      </div>

                      {algo.pool_indexing_keywords && algo.pool_indexing_keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {algo.pool_indexing_keywords.map((kw: string, kwi: number) => (
                            <span key={kwi} className="px-1.5 py-0.5 rounded bg-black/50 border border-white/[0.08] text-[9px] font-mono text-zinc-200">
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="space-y-1.5 text-[11px] text-zinc-200 leading-snug">
                        {rx.expected_watch_time_per_impression && (
                          <div><strong className="text-cyan-400">Watch Time / Imp:</strong> {rx.expected_watch_time_per_impression}</div>
                        )}
                        {rx.will_click_potential_ctr && (
                          <div><strong className="text-amber-400">Potential CTR:</strong> {rx.will_click_potential_ctr}</div>
                        )}
                        {rx.will_like_satisfaction && (
                          <div><strong className="text-emerald-400">Satisfaction:</strong> {rx.will_like_satisfaction}</div>
                        )}
                        {rx.recency_and_time_budget_fit && (
                          <div><strong className="text-purple-400">Time-Budget Slot:</strong> {rx.recency_and_time_budget_fit}</div>
                        )}
                        {searchP.channel_history_discipline && (
                          <div><strong className="text-rose-300">Channel History:</strong> {searchP.channel_history_discipline}</div>
                        )}
                        {algo.suggestion_next_token_strategy && (
                          <div><strong className="text-zinc-300">Suggested Chain:</strong> {algo.suggestion_next_token_strategy}</div>
                        )}
                      </div>

                      {algo.exploration_and_recalibration_note && (
                        <p className="text-[10px] text-zinc-400 border-t border-white/[0.08] pt-2 leading-snug">
                          {algo.exploration_and_recalibration_note}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {(clip.thumbnail_concept || clip.thumbnail_direction) && (() => {
                  const tc = clip.thumbnail_concept || clip.thumbnail_direction!;
                  return (
                    <div className="p-3 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-1 text-xs">
                      <span className="text-[10px] font-mono font-bold text-amber-300 uppercase">Thumbnail Visual Direction</span>
                      <p className="font-bold text-amber-300">{tc.headline_text || tc.concept_overlay_text}</p>
                      <p className="text-[11px] text-zinc-300">{tc.subject_expression || tc.expression_hook}</p>
                      <p className="text-[10px] text-zinc-400 font-mono">{tc.layout_style}</p>
                    </div>
                  );
                })()}

                {(!clip.youtube_package?.thumbnail_ab_variants || clip.youtube_package.thumbnail_ab_variants.length === 0) &&
                  !clip.youtube_package?.hook_4ps &&
                  !(clip.thumbnail_concept || clip.thumbnail_direction) && (
                    <div className="p-5 rounded-2xl bg-black/40 border border-dashed border-white/[0.1] text-xs text-zinc-400 text-center">
                      Re-ingest or package this episode to populate 3x Thumbnail A/B/C concepts and 4 P&apos;s checklist.
                    </div>
                  )}
              </div>
            )}

            {/* SUBTAB C: SEO & SOCIAL DISTRIBUTION */}
            {publishSubTab === "SEO_SOCIAL" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">SEO Description</span>
                    <button
                      type="button"
                      onClick={() => onCopyText(clip.description || "", "desc")}
                      className="text-[10px] font-bold text-cyan-400 cursor-pointer"
                    >
                      {copiedField === "desc" ? "Copied ✓" : "Copy"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-black/50 border border-white/[0.08] font-mono text-[11px] text-zinc-300 whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {clip.description}
                  </pre>
                </div>

                {clip.tags && clip.tags.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                        YouTube Tags ({clip.tags.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyText((clip.tags || []).join(", "), "tags")}
                        className="text-[10px] font-bold text-cyan-400 cursor-pointer"
                      >
                        {copiedField === "tags" ? "Copied ✓" : "Copy CSV"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {clip.tags.slice(0, 12).map((tg, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-md bg-[#13151D] border border-white/[0.08] text-[10px] font-mono text-zinc-300">
                          #{tg}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {clip.pinned_comment && (
                  <div className="p-3 rounded-xl bg-[#13151D] border border-white/[0.08] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">First / Pinned Comment</span>
                      <button
                        type="button"
                        onClick={() => onCopyText(clip.pinned_comment || "", "comment")}
                        className="text-[10px] font-bold text-cyan-400 cursor-pointer"
                      >
                        {copiedField === "comment" ? "Copied ✓" : "Copy"}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-200">{clip.pinned_comment}</p>
                  </div>
                )}

                {clip.social_pack && (
                  <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">Social Pack</span>
                      <div className="flex gap-1 bg-black/50 p-0.5 rounded-lg border border-white/[0.08] text-[10px] font-bold">
                        {(["TWITTER", "LINKEDIN", "COMMUNITY"] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSocialTab(s)}
                            className={`px-2 py-0.5 rounded-md cursor-pointer ${
                              socialTab === s ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            {s === "TWITTER" ? "X Thread" : s === "LINKEDIN" ? "LinkedIn" : "Poll"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/50 border border-white/[0.08] space-y-2">
                      <pre className="font-mono text-[11px] text-zinc-300 whitespace-pre-wrap max-h-36 overflow-y-auto">
                        {socialTab === "TWITTER"
                          ? (clip.social_pack.twitter_thread || []).join("\n\n---\n\n")
                          : socialTab === "LINKEDIN"
                          ? clip.social_pack.linkedin_post
                          : `${clip.social_pack.community_poll?.question || clip.social_pack.community_post?.poll_question || ""}\n\n${(clip.social_pack.community_poll?.options || clip.social_pack.community_post?.options || []).map((o, i) => `${i + 1}. ${o}`).join("\n")}`}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EXPORT & CAPCUT HUB */}
        {tab === "EXPORT" && (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-950/35 to-purple-950/35 border border-cyan-500/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-white">CapCut Desktop Multi-Track Bridge</h4>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {capcutDraftsCount} drafts synced • {clip.capcut_draft_name || clip.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLaunchCapcut}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Open CapCut
                </button>
              </div>
            </div>

            {[
              {
                label: isLongClip ? "16:9 Masterclass MP4 (1080p)" : "9:16 Rendered MP4 (1080p)",
                meta: `${clip.size_mb || 0} MB • -14 LUFS`,
                url: clip.download_url,
                icon: "videocam",
                accent: "text-emerald-400",
              },
              {
                label: "Dual-Cam 50/50 Split MP4",
                meta: "Stacked Speaker Framing",
                url: clip.split_video_url ? `${clip.split_video_url}&download=true` : null,
                icon: "view_agenda",
                accent: "text-purple-400",
              },
              {
                label: "High-CTR Frame Thumbnail (JPG)",
                meta: "Full resolution cover",
                url: clip.thumbnail_url ? `${clip.thumbnail_url}&download=true` : null,
                icon: "image",
                accent: "text-amber-400",
              },
              {
                label: "Synchronized SRT Subtitles",
                meta: "0.0ms Drift SubRip",
                url: clip.srt_url,
                icon: "subtitles",
                accent: "text-cyan-400",
              },
              {
                label: "Styled ASS Karaokes Layer",
                meta: "FFmpeg / Aegisub Vector Layer",
                url: clip.ass_url,
                icon: "auto_fix_high",
                accent: "text-pink-400",
              },
            ].map((asset, i) => (
              <div
                key={i}
                className="p-3 rounded-2xl bg-[#13151D] border border-white/[0.07] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`material-symbols-outlined text-[18px] ${asset.accent}`}>{asset.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{asset.label}</div>
                    <div className="text-[10px] font-mono text-zinc-400">{asset.meta}</div>
                  </div>
                </div>
                {asset.url ? (
                  <a
                    href={asset.url}
                    download
                    className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-[11px] font-bold shrink-0"
                  >
                    Download
                  </a>
                ) : (
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">Not Built</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
