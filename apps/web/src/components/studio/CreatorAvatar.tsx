"use client";

import { useState, useEffect } from "react";
import { CreatorProfile } from "./types";

interface CreatorAvatarProps {
  creator: CreatorProfile | null | undefined;
  sizeClass?: string;
  textSizeClass?: string;
}

export function CreatorAvatar({
  creator,
  sizeClass = "w-7 h-7",
  textSizeClass = "text-[11px]",
}: CreatorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [creator?.avatar_url, creator?.id]);

  const name = creator?.name || "Creator";
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  const accent = creator?.brand_colors?.accent || "#00F0FF";
  const glow = creator?.brand_colors?.bannerGlow || "#3CF540";

  if (!creator?.avatar_url || imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-full flex items-center justify-center font-extrabold font-sora text-white border border-white/20 shrink-0 shadow-sm ${textSizeClass}`}
        style={{
          background: `linear-gradient(135deg, ${accent}44, ${glow}33)`,
        }}
        title={name}
      >
        {initials || "C"}
      </div>
    );
  }

  return (
    <img
      src={creator.avatar_url}
      alt={name}
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-full object-cover border border-white/20 shrink-0 bg-zinc-900`}
    />
  );
}
