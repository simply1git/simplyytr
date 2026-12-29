import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export interface ChapterSpec {
  title: string;
  statLabel: string;
  statValue: number;
}

export interface LongFormPillarProps {
  title: string;
  channelName: string;
  accentColor: string;
  chapters: ChapterSpec[];
}

export const LongFormPillar: React.FC<LongFormPillarProps> = ({
  title,
  channelName,
  accentColor,
  chapters,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames)) * 100);
  const titlePop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.06]);
  const activeIdx = Math.min(
    chapters.length - 1,
    Math.floor((frame / Math.max(1, durationInFrames)) * chapters.length)
  );
  const activeChapter = chapters[activeIdx] || { title: 'Deep Dive', statLabel: 'Score', statValue: 85 };
  const barWidth = interpolate(frame % Math.max(1, Math.floor(durationInFrames / chapters.length)), [0, 45], [0, activeChapter.statValue], {
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 20% 20%, #172554 0%, #0B0F19 70%)',
        color: '#F8FAFC',
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: 80,
        justifyContent: 'space-between',
        transform: `scale(${zoom})`,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: 2, color: accentColor }}>
          {channelName.toUpperCase()} // PILLAR DEEP DIVE
        </span>
        <span style={{ fontSize: 22, color: '#94A3B8' }}>
          CHAPTER {activeIdx + 1}/{chapters.length}: {activeChapter.title}
        </span>
      </div>

      <div style={{ transform: `translateY(${(1 - titlePop) * 40}px)`, opacity: titlePop }}>
        <h1 style={{ fontSize: 74, lineHeight: 1.08, margin: '0 0 36px', maxWidth: 1450 }}>{title}</h1>
        <div
          style={{
            background: 'rgba(15, 23, 42, 0.85)',
            border: `2px solid ${accentColor}`,
            borderRadius: 20,
            padding: 36,
            maxWidth: 960,
          }}
        >
          <div style={{ fontSize: 28, color: '#CBD5E1', marginBottom: 16 }}>
            {activeChapter.statLabel}: <strong style={{ color: accentColor }}>{Math.round(barWidth)}%</strong>
          </div>
          <div style={{ height: 26, background: '#1E293B', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${barWidth}%`, height: '100%', background: accentColor, borderRadius: 999 }} />
          </div>
        </div>
      </div>

      <div>
        <div style={{ height: 8, background: '#1E293B', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ width: `${progressPct}%`, height: '100%', background: accentColor }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
