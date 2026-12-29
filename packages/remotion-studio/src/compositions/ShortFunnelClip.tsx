import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';

export interface WordCue {
  text: string;
  startFrame: number;
  endFrame: number;
}

export interface ShortFunnelClipProps {
  hookBanner: string;
  relatedLongFormTitle: string;
  accentColor: string;
  words: WordCue[];
}

export const ShortFunnelClip: React.FC<ShortFunnelClipProps> = ({
  hookBanner,
  relatedLongFormTitle,
  accentColor,
  words,
}) => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, #09090B 0%, #0F172A 60%, #020617 100%)',
        color: '#FFFFFF',
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: '110px 64px 160px',
        justifyContent: 'space-between',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          background: accentColor,
          color: '#020617',
          padding: '16px 32px',
          borderRadius: 14,
          fontWeight: 900,
          fontSize: 38,
          letterSpacing: 1,
        }}
      >
        {hookBanner}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 18, maxWidth: 920 }}>
        {words.map((w, idx) => {
          const isActive = frame >= w.startFrame && frame <= w.endFrame;
          return (
            <span
              key={idx}
              style={{
                fontSize: isActive ? 86 : 74,
                fontWeight: 900,
                color: isActive ? '#FFE500' : '#F8FAFC',
                textShadow: '0 6px 24px rgba(0,0,0,0.85)',
                transition: 'all 0.08s linear',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>

      <div
        style={{
          background: 'rgba(15, 23, 42, 0.92)',
          border: `2px solid ${accentColor}`,
          borderRadius: 18,
          padding: '20px 28px',
          width: '100%',
        }}
      >
        <div style={{ fontSize: 24, color: accentColor, fontWeight: 700, marginBottom: 6 }}>
          TAP RELATED VIDEO FOR FULL DEEP DIVE
        </div>
        <div style={{ fontSize: 28, fontWeight: 600, color: '#F8FAFC' }}>{relatedLongFormTitle}</div>
      </div>
    </AbsoluteFill>
  );
};
