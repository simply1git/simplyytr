"use client";

import { useState, useEffect, useMemo } from "react";
import { CreatorProfile, EpisodeSummary, PodcastClip, WorkspaceMode } from "./types";
import { SUBTITLE_PRESETS } from "./constants";

interface CommandItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  icon: string;
  action: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  creators: CreatorProfile[];
  episodes: EpisodeSummary[];
  shorts: PodcastClip[];
  longClips: PodcastClip[];
  onSelectCreator: (id: string) => void;
  onSelectEpisode: (id: string) => void;
  onSelectClip: (clip: PodcastClip) => void;
  onSelectPreset: (presetId: string) => void;
  onSelectMode: (mode: WorkspaceMode) => void;
  onOpenBrandingEditor: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  creators,
  episodes,
  shorts,
  longClips,
  onSelectCreator,
  onSelectEpisode,
  onSelectClip,
  onSelectPreset,
  onSelectMode,
  onOpenBrandingEditor,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const items: CommandItem[] = useMemo(() => {
    const list: CommandItem[] = [
      {
        id: "action-edit-brand",
        category: "Actions",
        title: "Edit Dual-Channel Brand Kit",
        subtitle: "Customize Shorts & Clips channel names, handles, watermarks & colors",
        icon: "palette",
        action: () => onOpenBrandingEditor(),
      },
      {
        id: "mode-studio",
        category: "Workspace",
        title: "Switch to Studio NLE Workspace",
        subtitle: "3-Zone editor, Live Caption HUD & Interactive Timeline",
        icon: "auto_awesome_motion",
        action: () => onSelectMode("STUDIO"),
      },
      {
        id: "mode-creators",
        category: "Workspace",
        title: "Switch to Creators & Auto-Ingest Hub",
        subtitle: "Add any YouTube creator, fetch videos, or upload local podcast",
        icon: "podcasts",
        action: () => onSelectMode("CREATORS"),
      },
      {
        id: "mode-matrix",
        category: "Workspace",
        title: "Switch to Dual-Channel Distribution Matrix",
        subtitle: "Compare Stream A Shorts vs Stream B Long Masterclasses",
        icon: "hub",
        action: () => onSelectMode("MATRIX"),
      },
      {
        id: "mode-system",
        category: "Workspace",
        title: "Switch to System & Compliance Lab",
        subtitle: "Queue inspector, Content ID scanner, logs & engine settings",
        icon: "verified_user",
        action: () => onSelectMode("SYSTEM"),
      },
    ];

    for (const c of creators) {
      list.push({
        id: `creator-${c.id}`,
        category: "Switch Creator",
        title: c.name,
        subtitle: `${c.show_title || c.handle} → ${c.shorts_channel?.name || "Shorts"} & ${c.clips_channel?.name || "Clips"}`,
        icon: "person",
        action: () => onSelectCreator(c.id),
      });
    }

    for (const ep of episodes) {
      list.push({
        id: `ep-${ep.id}`,
        category: "Switch Episode",
        title: ep.title,
        subtitle: `${ep.guest} • ${ep.duration_formatted} • ${ep.viral_shorts_count} shorts / ${ep.long_clips_count} clips`,
        icon: "library_music",
        action: () => onSelectEpisode(ep.id),
      });
    }

    for (const s of shorts) {
      list.push({
        id: `short-${s.id}`,
        category: "9:16 Viral Short",
        title: s.title || s.banner || s.id,
        subtitle: `VRS ${s.vrs_score || 78} • ${s.duration || 35}s`,
        icon: "bolt",
        action: () => {
          onSelectClip(s);
          onSelectMode("STUDIO");
        },
      });
    }

    for (const l of longClips) {
      list.push({
        id: `long-${l.id}`,
        category: "16:9 Masterclass",
        title: l.title_primary || l.topic || l.id,
        subtitle: `${l.duration_formatted || "7m"} • ${l.theme || "Masterclass"}`,
        icon: "movie",
        action: () => {
          onSelectClip(l);
          onSelectMode("STUDIO");
        },
      });
    }

    for (const p of SUBTITLE_PRESETS) {
      list.push({
        id: `preset-${p.id}`,
        category: "Subtitle Preset",
        title: p.name,
        subtitle: `${p.badge} — ${p.description}`,
        icon: "subtitles",
        action: () => onSelectPreset(p.id),
      });
    }

    return list;
  }, [creators, episodes, shorts, longClips, onSelectCreator, onSelectEpisode, onSelectClip, onSelectPreset, onSelectMode, onOpenBrandingEditor]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((idx) => (filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Studio Command Palette"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#11131A] border border-white/[0.12] shadow-2xl shadow-black/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
          <span className="material-symbols-outlined text-cyan-400 text-[20px]">search</span>
          <input
            id="command-palette-search"
            name="command-palette-search"
            aria-label="Search commands, creators, episodes, clips, and presets"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to creator, episode, short, masterclass, or preset..."
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-zinc-400 border border-white/10">
            ESC
          </kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">No matching commands or assets found.</div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? "bg-cyan-500/15 border border-cyan-500/30" : "border border-transparent hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? "bg-cyan-500/20 text-cyan-300" : "bg-white/[0.05] text-zinc-400"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[17px]">{item.icon}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-zinc-400 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/[0.05] text-zinc-400 shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
