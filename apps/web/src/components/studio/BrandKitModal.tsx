"use client";

import { useState, useEffect } from "react";
import { CreatorProfile } from "./types";
import { deriveChannelDefaults, SUBTITLE_PRESETS } from "./constants";

interface BrandKitModalProps {
  open: boolean;
  mode: "EDIT" | "ADD";
  creator: CreatorProfile | null;
  onClose: () => void;
  onSaveBranding: (payload: any) => Promise<boolean>;
  onAddCreator: (payload: {
    handle: string;
    stylePreset: string;
    customName?: string;
    customShowTitle?: string;
    customShortsName?: string;
    customClipsName?: string;
    extraSourceUrls?: string;
  }) => Promise<boolean>;
}

export function BrandKitModal({
  open,
  mode,
  creator,
  onClose,
  onSaveBranding,
  onAddCreator,
}: BrandKitModalProps) {
  // Add Creator Form
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newShowTitle, setNewShowTitle] = useState("");
  const [extraSourceUrls, setExtraSourceUrls] = useState("");
  const [newShortsName, setNewShortsName] = useState("");
  const [newClipsName, setNewClipsName] = useState("");
  const [newPreset, setNewPreset] = useState("SHAMANI_STUDIO_PRO");

  // Edit Existing Creator Brand Kit Form
  const [name, setName] = useState("");
  const [showTitle, setShowTitle] = useState("");
  const [shortsName, setShortsName] = useState("");
  const [shortsHandle, setShortsHandle] = useState("");
  const [shortsWatermark, setShortsWatermark] = useState("");
  const [clipsName, setClipsName] = useState("");
  const [clipsHandle, setClipsHandle] = useState("");
  const [clipsWatermark, setClipsWatermark] = useState("");
  const [primaryHighlight, setPrimaryHighlight] = useState("#FFE500");
  const [bannerGlow, setBannerGlow] = useState("#3CF540");
  const [accentColor, setAccentColor] = useState("#06B6D4");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === "EDIT" && creator) {
      const defaults = deriveChannelDefaults(creator.handle || creator.name);
      setName(creator.name || "");
      setShowTitle(creator.show_title || creator.name || "");
      setShortsName(creator.shorts_channel?.name || defaults.shortsName);
      setShortsHandle(creator.shorts_channel?.handle || defaults.shortsHandle);
      setShortsWatermark(creator.shorts_channel?.watermark || defaults.shortsWatermark);
      setClipsName(creator.clips_channel?.name || defaults.clipsName);
      setClipsHandle(creator.clips_channel?.handle || defaults.clipsHandle);
      setClipsWatermark(creator.clips_channel?.watermark || defaults.clipsWatermark);
      setPrimaryHighlight(creator.brand_colors?.primaryHighlight || "#FFE500");
      setBannerGlow(creator.brand_colors?.bannerGlow || "#3CF540");
      setAccentColor(creator.brand_colors?.accent || "#06B6D4");
    } else if (mode === "ADD") {
      setNewName("");
      setNewHandle("");
      setNewShowTitle("");
      setExtraSourceUrls("");
      setNewShortsName("");
      setNewClipsName("");
      setNewPreset("SHAMANI_STUDIO_PRO");
    }
  }, [open, mode, creator]);

  if (!open) return null;

  const derivedPreview = deriveChannelDefaults(newName || newHandle || "creator");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "ADD" ? "Add Creator Profile" : "Edit Dual-Channel Brand Kit"}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#11131A] border border-white/[0.12] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#151824]">
          <div>
            <h3 className="text-sm font-extrabold text-white font-sora flex items-center gap-2">
              <span className="material-symbols-outlined text-cyan-400 text-[18px]">
                {mode === "ADD" ? "person_add" : "palette"}
              </span>
              {mode === "ADD"
                ? "Add Creator & Channels to Collect Data From"
                : `Edit Dual-Channel Brand Kit — ${creator?.name}`}
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {mode === "ADD"
                ? "Enter a creator name, primary source channel URL/@handle, optional extra channels, and output presets."
                : "Customize output channel destinations, handles, FFmpeg watermarks, and real-time caption colors."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Brand Kit Modal"
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-5 max-h-[78vh] overflow-y-auto space-y-4">
          {mode === "ADD" ? (
            <>
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="add-creator-name" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                      Creator / Brand Name (Optional)
                    </label>
                    <input
                      id="add-creator-name"
                      name="add-creator-name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Alex Hormozi (auto-fills from YouTube)"
                      className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-creator-show" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                      Show / Podcast Name (Optional)
                    </label>
                    <input
                      id="add-creator-show"
                      name="add-creator-show"
                      value={newShowTitle}
                      onChange={(e) => setNewShowTitle(e.target.value)}
                      placeholder="e.g. The Game, Modern Wisdom"
                      className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="add-creator-handle" className="text-[10px] font-mono uppercase text-cyan-300 font-bold block mb-1">
                    Primary YouTube Channel URL or @Handle *
                  </label>
                  <input
                    id="add-creator-handle"
                    name="add-creator-handle"
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="e.g. @AlexHormozi, https://www.youtube.com/@hubermanlab, or channel URL"
                    className="w-full h-10 px-3 rounded-xl bg-black/50 border border-cyan-500/30 text-sm text-white outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label htmlFor="add-creator-extra-urls" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    Additional Source Channels / Playlists (Optional)
                  </label>
                  <textarea
                    id="add-creator-extra-urls"
                    name="add-creator-extra-urls"
                    rows={2}
                    value={extraSourceUrls}
                    onChange={(e) => setExtraSourceUrls(e.target.value)}
                    placeholder="e.g. https://www.youtube.com/@rajshamaniclips, https://www.youtube.com/@RajShamani.Shorts"
                    className="w-full p-2.5 rounded-xl bg-black/50 border border-white/[0.1] text-xs font-mono text-white outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="add-creator-shorts" className="text-[10px] font-mono uppercase text-emerald-400 block mb-1">
                      Output Shorts Channel
                    </label>
                    <input
                      id="add-creator-shorts"
                      name="add-creator-shorts"
                      value={newShortsName}
                      onChange={(e) => setNewShortsName(e.target.value)}
                      placeholder={derivedPreview.shortsName}
                      className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs font-mono text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-creator-clips" className="text-[10px] font-mono uppercase text-cyan-400 block mb-1">
                      Output Clips Channel
                    </label>
                    <input
                      id="add-creator-clips"
                      name="add-creator-clips"
                      value={newClipsName}
                      onChange={(e) => setNewClipsName(e.target.value)}
                      placeholder={derivedPreview.clipsName}
                      className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs font-mono text-white outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-creator-preset" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                      Default Editing Preset
                    </label>
                    <select
                      id="add-creator-preset"
                      name="add-creator-preset"
                      value={newPreset}
                      onChange={(e) => setNewPreset(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white outline-none focus:border-cyan-400"
                    >
                      {SUBTITLE_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2 text-xs">
                <span className="text-[10px] font-mono uppercase text-cyan-400 font-bold block">
                  Provisioned Channels Preview
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                    <div className="text-emerald-400 font-bold">⚡ Stream A (9:16 Shorts)</div>
                    <div className="text-white mt-0.5">{newShortsName.trim() || derivedPreview.shortsName}</div>
                    <div className="text-zinc-400 text-[10px]">
                      @{((newShortsName.trim() || derivedPreview.shortsName).replace(/^@/, ""))}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25">
                    <div className="text-cyan-400 font-bold">🎬 Stream B (16:9 Clips)</div>
                    <div className="text-white mt-0.5">{newClipsName.trim() || derivedPreview.clipsName}</div>
                    <div className="text-zinc-400 text-[10px]">
                      @{((newClipsName.trim() || derivedPreview.clipsName).replace(/^@/, ""))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newHandle.trim() || submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    const ok = await onAddCreator({
                      handle: newHandle.trim(),
                      stylePreset: newPreset,
                      customName: newName.trim() || undefined,
                      customShowTitle: newShowTitle.trim() || undefined,
                      customShortsName: newShortsName.trim() || undefined,
                      customClipsName: newClipsName.trim() || undefined,
                      extraSourceUrls: extraSourceUrls.trim() || undefined,
                    });
                    setSubmitting(false);
                    if (ok) onClose();
                  }}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? "Collecting Channel Data..." : "Add Creator & Collect Data"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-brand-creator-name" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    Creator / Host Name
                  </label>
                  <input
                    id="edit-brand-creator-name"
                    name="edit-brand-creator-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label htmlFor="edit-brand-show-name" className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                    Podcast / Show Name
                  </label>
                  <input
                    id="edit-brand-show-name"
                    name="edit-brand-show-name"
                    value={showTitle}
                    onChange={(e) => setShowTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/[0.1] text-xs text-white outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                  <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase block">
                    ⚡ Stream A — 9:16 Shorts Channel
                  </span>
                  <input
                    id="edit-shorts-name"
                    name="edit-shorts-name"
                    aria-label="Stream A Shorts channel name"
                    value={shortsName}
                    onChange={(e) => setShortsName(e.target.value)}
                    placeholder="Channel Name"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-emerald-400"
                  />
                  <input
                    id="edit-shorts-handle"
                    name="edit-shorts-handle"
                    aria-label="Stream A Shorts channel handle"
                    value={shortsHandle}
                    onChange={(e) => setShortsHandle(e.target.value)}
                    placeholder="@handle"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-emerald-400"
                  />
                  <input
                    id="edit-shorts-watermark"
                    name="edit-shorts-watermark"
                    aria-label="Stream A Shorts watermark text"
                    value={shortsWatermark}
                    onChange={(e) => setShortsWatermark(e.target.value)}
                    placeholder="Watermark Overlay Text"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30 space-y-2">
                  <span className="text-[10px] font-mono font-bold text-cyan-400 uppercase block">
                    🎬 Stream B — 16:9 Clips Channel
                  </span>
                  <input
                    id="edit-clips-name"
                    name="edit-clips-name"
                    aria-label="Stream B Clips channel name"
                    value={clipsName}
                    onChange={(e) => setClipsName(e.target.value)}
                    placeholder="Channel Name"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-cyan-400"
                  />
                  <input
                    id="edit-clips-handle"
                    name="edit-clips-handle"
                    aria-label="Stream B Clips channel handle"
                    value={clipsHandle}
                    onChange={(e) => setClipsHandle(e.target.value)}
                    placeholder="@handle"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-cyan-400"
                  />
                  <input
                    id="edit-clips-watermark"
                    name="edit-clips-watermark"
                    aria-label="Stream B Clips watermark text"
                    value={clipsWatermark}
                    onChange={(e) => setClipsWatermark(e.target.value)}
                    placeholder="Watermark Overlay Text"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Brand Palette + Live Swatch Preview */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-3">
                <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase block">
                  Visual Palette (Live Caption &amp; HUD Preview)
                </span>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <label htmlFor="brand-color-pop" className="flex items-center gap-2 bg-black/45 p-2 rounded-lg border border-white/10 cursor-pointer">
                    <input id="brand-color-pop" name="brand-color-pop" type="color" value={primaryHighlight} onChange={(e) => setPrimaryHighlight(e.target.value)} />
                    <span className="font-mono text-[11px] text-zinc-300">Word Pop</span>
                  </label>
                  <label htmlFor="brand-color-banner" className="flex items-center gap-2 bg-black/45 p-2 rounded-lg border border-white/10 cursor-pointer">
                    <input id="brand-color-banner" name="brand-color-banner" type="color" value={bannerGlow} onChange={(e) => setBannerGlow(e.target.value)} />
                    <span className="font-mono text-[11px] text-zinc-300">Banner</span>
                  </label>
                  <label htmlFor="brand-color-accent" className="flex items-center gap-2 bg-black/45 p-2 rounded-lg border border-white/10 cursor-pointer">
                    <input id="brand-color-accent" name="brand-color-accent" type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
                    <span className="font-mono text-[11px] text-zinc-300">Accent</span>
                  </label>
                </div>

                {/* Live Visual Preview Box */}
                <div className="p-3 rounded-xl bg-black border border-white/[0.08] flex flex-col items-center gap-1.5 text-center">
                  <span className="text-[9px] font-mono text-zinc-400 uppercase tracking-widest">
                    {shortsWatermark || "STUDIO // SHORTS"}
                  </span>
                  <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: bannerGlow }}>
                    WHY YOU MUST START TODAY
                  </div>
                  <div className="text-sm font-black">
                    <span style={{ color: "#E5E7EB" }}>FOCUS </span>
                    <span style={{ color: primaryHighlight }}>CHANGES </span>
                    <span style={{ color: accentColor }}>EVERYTHING</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    const ok = await onSaveBranding({
                      channelId: creator?.id,
                      name: name.trim(),
                      host_name: name.trim(),
                      show_title: showTitle.trim(),
                      brand_colors: { primaryHighlight, bannerGlow, accent: accentColor },
                      shortsChannel: {
                        name: shortsName.trim(),
                        handle: shortsHandle.trim().startsWith("@") ? shortsHandle.trim() : `@${shortsHandle.trim()}`,
                        watermark: shortsWatermark.trim(),
                      },
                      clipsChannel: {
                        name: clipsName.trim(),
                        handle: clipsHandle.trim().startsWith("@") ? clipsHandle.trim() : `@${clipsHandle.trim()}`,
                        watermark: clipsWatermark.trim(),
                      },
                    });
                    setSubmitting(false);
                    if (ok) onClose();
                  }}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? "Saving..." : "Save Brand Kit"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
