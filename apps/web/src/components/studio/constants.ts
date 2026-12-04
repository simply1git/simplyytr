import { BrandColors } from "./types";

export interface PresetStyleSpec {
  id: string;
  name: string;
  badge: string;
  benchmark: string;
  description: string;
  defaultHighlight: string;
  defaultBannerGlow: string;
  fontClass: string;
  sampleLine: string;
  sampleActiveWord: string;
  isPill?: boolean;
  isSerif?: boolean;
  isHighlighter?: boolean;
  isGradient?: boolean;
}

export const SUBTITLE_PRESETS: PresetStyleSpec[] = [
  {
    id: "SHAMANI_STUDIO_PRO",
    name: "Studio Pro (Flagship 10/10)",
    badge: "10/10 Benchmark",
    benchmark: "Broadcast Neon & Amber",
    description: "Ambient lower plate, high-clarity sharpening, neon top banner & radiant amber glow.",
    defaultHighlight: "#FFE500",
    defaultBannerGlow: "#3CF540",
    fontClass: "font-black italic uppercase tracking-tight",
    sampleLine: "NOBODY SHOULD FOLLOW",
    sampleActiveWord: "NOBODY",
  },
  {
    id: "SHAMANI_NEON_AMBER",
    name: "Neon & Amber High-Energy",
    badge: "Climax Burst",
    benchmark: "Podcast Viral Clips",
    description: "Electric neon top hook banner with solar amber kinetic highlights & intense emphasis.",
    defaultHighlight: "#FFE600",
    defaultBannerGlow: "#74F549",
    fontClass: "font-black italic uppercase tracking-tight",
    sampleLine: "MINDSET CHANGES EVERYTHING",
    sampleActiveWord: "CHANGES",
  },
  {
    id: "HORMOZI_BEAST_POP",
    name: "Kinetic Pop (Hormozi / Beast)",
    badge: "High Velocity",
    benchmark: "1-2 Word Bounce",
    description: "Ultra-bold rapid word scale bounce with thick 6px outline and neon bursts.",
    defaultHighlight: "#FFFF00",
    defaultBannerGlow: "#00FF44",
    fontClass: "font-extrabold uppercase tracking-tighter",
    sampleLine: "STOP COMPARING",
    sampleActiveWord: "STOP",
  },
  {
    id: "ALI_ABDAAL_CLEAN",
    name: "Clean Minimalist Rail",
    badge: "Deep Work",
    benchmark: "Clean Creator Rail",
    description: "Translucent rounded pill container with crisp sans-serif text and honey gold insights.",
    defaultHighlight: "#FFD166",
    defaultBannerGlow: "#F8F9FA",
    fontClass: "font-semibold tracking-normal",
    sampleLine: "Consistent small habits matter",
    sampleActiveWord: "Consistent",
    isPill: true,
  },
  {
    id: "DOAC_CINEMATIC_DARK",
    name: "Dramatic Serif Cinematic",
    badge: "Emotional Gravitas",
    benchmark: "Editorial Podcast",
    description: "Feathered copper/amber glow with warm serif italics built for deep vulnerability moments.",
    defaultHighlight: "#E5A93C",
    defaultBannerGlow: "#E5E7EB",
    fontClass: "font-serif italic font-bold",
    sampleLine: "That moment broke me",
    sampleActiveWord: "broke",
    isSerif: true,
  },
  {
    id: "VOX_DOCUMENTARY_ACCENT",
    name: "Documentary Highlighter",
    badge: "Investigative",
    benchmark: "Dossier Visuals",
    description: "Tracked small-caps top tag paired with yellow/crimson marker highlighter blocks.",
    defaultHighlight: "#FFF04B",
    defaultBannerGlow: "#EF4444",
    fontClass: "font-black uppercase tracking-wide",
    sampleLine: "THE DATA SHOWS WHY",
    sampleActiveWord: "DATA",
    isHighlighter: true,
  },
  {
    id: "KARAOKE_SWEEP_GRADIENT",
    name: "Progressive Gradient Wave",
    badge: "Fluid Motion",
    benchmark: "Modern Reels Flow",
    description: "Smooth word-by-word progressive sweep blending cyan into warm sunset gold.",
    defaultHighlight: "#00E5FF",
    defaultBannerGlow: "#FFAA00",
    fontClass: "font-bold tracking-tight",
    sampleLine: "Listen closely to this",
    sampleActiveWord: "closely",
    isGradient: true,
  },
];

export function resolveCreatorColors(colors?: BrandColors, presetId?: string): BrandColors {
  const spec = SUBTITLE_PRESETS.find((p) => p.id === presetId) || SUBTITLE_PRESETS[0];
  return {
    primaryHighlight: colors?.primaryHighlight || spec.defaultHighlight,
    bannerGlow: colors?.bannerGlow || spec.defaultBannerGlow,
    accent: colors?.accent || "#00F0FF",
  };
}

export function deriveChannelDefaults(creatorNameOrHandle: string) {
  const clean = creatorNameOrHandle.replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "") || "Creator";
  const upper = creatorNameOrHandle.replace(/^@/, "").toUpperCase().slice(0, 18) || "CREATOR";
  return {
    shortsName: `${clean}_shorts`,
    shortsHandle: `@${clean}_shorts`,
    shortsWatermark: `${upper} // SHORTS`,
    clipsName: `${clean}_clips`,
    clipsHandle: `@${clean}_clips`,
    clipsWatermark: `${upper} // CLIPS`,
    lowerThirdPrefix: `❙ ${upper} CLIPS`,
  };
}
