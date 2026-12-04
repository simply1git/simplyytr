"use client";

import { useState, useRef, useEffect } from "react";
import { CreatorProfile, IngestionStatus, WorkspaceMode, YouTubeAuthStatus } from "./types";
import { CreatorAvatar } from "./CreatorAvatar";

interface TopCommandBarProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  creators: CreatorProfile[];
  activeCreator: CreatorProfile | null;
  onSelectCreator: (creatorId: string) => void;
  onOpenBrandingEditor: () => void;
  onOpenAddCreator: () => void;
  onOpenCommandPalette: () => void;
  ingestionStatus?: IngestionStatus;
  dbStatus: "CONNECTED" | "OFFLINE" | "CHECKING";
  youtubeAuth?: YouTubeAuthStatus;
  capcutInstalled: boolean;
  onLaunchCapcut: () => void;
}

export function TopCommandBar({
  mode,
  onModeChange,
  creators,
  activeCreator,
  onSelectCreator,
  onOpenBrandingEditor,
  onOpenAddCreator,
  onOpenCommandPalette,
  ingestionStatus,
  dbStatus,
  youtubeAuth,
  capcutInstalled,
  onLaunchCapcut,
}: TopCommandBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const shortsName = activeCreator?.shorts_channel?.name || `${activeCreator?.id || "creator"}_shorts`;
  const clipsName = activeCreator?.clips_channel?.name || `${activeCreator?.id || "creator"}_clips`;
  const bannerColor = activeCreator?.brand_colors?.bannerGlow || "#10B981";
  const accentColor = activeCreator?.brand_colors?.accent || "#06B6D4";

  const modes: Array<{ id: WorkspaceMode; label: string; shortLabel: string; icon: string }> = [
    { id: "STUDIO", label: "Studio", shortLabel: "Studio", icon: "auto_awesome_motion" },
    { id: "CREATORS", label: "Creators & Research", shortLabel: "Creators", icon: "podcasts" },
    { id: "MATRIX", label: "Distribution Matrix", shortLabel: "Matrix", icon: "hub" },
    { id: "SYSTEM", label: "Cloud & System", shortLabel: "System", icon: "verified_user" },
  ];

  return (
    <header className="shrink-0 border-b border-white/[0.08] bg-[#0B0C11]/95 backdrop-blur-xl z-40">
      <div className="h-14 px-4 flex items-center justify-between gap-3">
        {/* Left: Brand Identity + Primary Navigation */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onModeChange("STUDIO")}
            className="flex items-center gap-2.5 text-left group shrink-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-purple-600 p-[1px] shadow-[0_0_18px_rgba(6,182,212,0.28)]">
              <div className="w-full h-full rounded-[11px] bg-[#09090B] flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px] text-cyan-400 group-hover:scale-110 transition-transform duration-150">
                  bolt
                </span>
              </div>
            </div>
            <div className="hidden sm:block leading-none">
              <div className="flex items-center gap-1.5">
                <span className="font-sora font-extrabold text-sm tracking-tight text-white">SIMPLYYTR</span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                  PRO
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 font-mono mt-0.5">Studio &amp; Cloud Engine</p>
            </div>
          </button>

          {/* Desktop Navigation Tabs */}
          <nav
            aria-label="Primary Workspace"
            className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.06]"
          >
            {modes.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onModeChange(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                    active
                      ? "bg-white/[0.11] text-white shadow-sm border border-white/[0.12]"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  <span className={`material-symbols-outlined text-[15px] ${active ? "text-cyan-400" : "text-zinc-500"}`}>
                    {m.icon}
                  </span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Center/Right: Creator Profile + Destination Pill + Quick Tools */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Creator Selector */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-expanded={dropdownOpen}
              aria-label="Switch Active Creator Profile"
              className="h-9 px-2.5 rounded-xl bg-[#13151D] hover:bg-[#191C27] border border-white/[0.08] hover:border-cyan-500/40 flex items-center gap-2 transition-all duration-150 cursor-pointer"
            >
              <CreatorAvatar creator={activeCreator} sizeClass="w-5 h-5" textSizeClass="text-[9px]" />
              <div className="text-left leading-tight max-w-[130px] sm:max-w-[155px]">
                <div className="text-xs font-bold text-white truncate">{activeCreator?.name || "Select Creator"}</div>
                <div className="text-[10px] text-zinc-400 font-mono truncate">
                  {activeCreator?.show_title || activeCreator?.handle || "Creator Kit"}
                </div>
              </div>
              <span className="material-symbols-outlined text-[16px] text-zinc-400">
                {dropdownOpen ? "expand_less" : "expand_more"}
              </span>
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#11131A]/95 backdrop-blur-xl border border-white/[0.12] shadow-[0_16px_48px_rgba(0,0,0,0.75)] overflow-hidden z-50">
                <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold">
                    Creator Network Profiles ({creators.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenAddCreator();
                    }}
                    className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    Add Creator
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
                  {creators.map((c) => {
                    const isActive = c.id === activeCreator?.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onSelectCreator(c.id);
                          setDropdownOpen(false);
                        }}
                        className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer ${
                          isActive
                            ? "bg-cyan-500/15 border border-cyan-500/35"
                            : "hover:bg-white/[0.05] border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CreatorAvatar creator={c} sizeClass="w-7 h-7" textSizeClass="text-[10px]" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{c.name}</div>
                            <div className="text-[10px] text-zinc-400 font-mono truncate">
                              {c.handle} • {c.shorts_channel?.name || `${c.id}_shorts`}
                            </div>
                          </div>
                        </div>
                        {isActive && <span className="material-symbols-outlined text-[16px] text-cyan-400">check_circle</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="p-2 border-t border-white/[0.06] bg-black/30">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenBrandingEditor();
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px] text-cyan-400">palette</span>
                    Customize Active Brand Kit
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Dual-Channel Output Pill */}
          <button
            type="button"
            onClick={onOpenBrandingEditor}
            title="Edit Shorts & Clips output channels and watermark palette"
            className="hidden 2xl:flex items-center gap-2 h-9 px-3 rounded-xl bg-[#13151D] hover:bg-[#191C27] border border-white/[0.08] text-xs transition-all cursor-pointer"
          >
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-200">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bannerColor }} />
              <span className="font-bold">{shortsName}</span>
            </span>
            <span className="text-zinc-600">/</span>
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-200">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentColor }} />
              <span className="font-bold">{clipsName}</span>
            </span>
            <span className="material-symbols-outlined text-[13px] text-zinc-400 ml-0.5">edit</span>
          </button>

          {/* Ingestion Progress Chip */}
          {ingestionStatus?.active && (
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-mono animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>
                {ingestionStatus.stage} ({ingestionStatus.progress}%)
              </span>
            </div>
          )}

          {/* Command Palette */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden sm:flex items-center gap-2 h-9 px-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-400 hover:text-white transition-all cursor-pointer"
            title="Open Command Palette (Ctrl+K)"
            aria-label="Open Command Palette"
          >
            <span className="material-symbols-outlined text-[15px]">search</span>
            <span className="hidden xl:inline text-[11px]">Jump...</span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-zinc-400 border border-white/10">
              ⌘K
            </kbd>
          </button>

          {capcutInstalled && (
            <button
              type="button"
              onClick={onLaunchCapcut}
              className="hidden xl:flex items-center gap-1.5 h-9 px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/25 text-xs font-bold transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">content_cut</span>
              <span>CapCut</span>
            </button>
          )}

          {/* Live Runtime Status Pill */}
          <button
            type="button"
            onClick={() => onModeChange("SYSTEM")}
            className={`flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-[10px] font-mono font-bold border transition-colors cursor-pointer ${
              dbStatus === "CONNECTED"
                ? youtubeAuth?.autoPublishOnline
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/15"
                : "bg-zinc-900 text-zinc-400 border-white/10"
            }`}
            title={`PostgreSQL: ${dbStatus} • YouTube Auto-Publish: ${youtubeAuth?.autoPublishOnline ? "ON" : "OFF"}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${dbStatus === "CONNECTED" ? "bg-emerald-400" : "bg-amber-400"}`} />
            <span className="hidden sm:inline">
              {dbStatus === "CONNECTED" ? (youtubeAuth?.autoPublishOnline ? "24/7 LIVE" : "DB ONLINE") : "OFFLINE"}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Bar */}
      <nav
        aria-label="Mobile Workspace Navigation"
        className="md:hidden px-3 pb-2 flex items-center gap-1 overflow-x-auto"
      >
        {modes.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                active
                  ? "bg-white/12 text-white border border-white/15"
                  : "text-zinc-400 hover:text-white border border-transparent"
              }`}
            >
              <span className={`material-symbols-outlined text-[14px] ${active ? "text-cyan-400" : "text-zinc-500"}`}>
                {m.icon}
              </span>
              {m.shortLabel}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
