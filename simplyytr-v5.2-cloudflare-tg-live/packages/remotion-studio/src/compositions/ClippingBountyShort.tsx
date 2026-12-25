import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { WordCue } from './ShortFunnelClip';

export interface ClippingBountyShortProps {
  campaignBadge: string;
  accentColor: string;
  words: WordCue[];
}

export const ClippingBountyShort: React.FC<ClippingBountyShortProps> = ({
  campaignBadge,
  accentColor,
  words,
}) => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        background: '#09090B',
        color: '#FFFFFF',
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: '100px 56px 180px',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          alignSelf: 'flex-start',
          background: 'rgba(0,0,0,0.72)',
          border: `2px solid ${accentColor}`,
          borderRadius: 999,
          padding: '10px 24px',
          fontSize: 26,
          fontWeight: 700,
          color: accentColor,
        }}
      >
        {campaignBadge}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
        {words.map((w, i) => {
          const active = frame >= w.startFrame && frame <= w.endFrame;
          return (
            <span
              key={i}
              style={{
                fontSize: active ? 84 : 72,
                fontWeight: 900,
                color: active ? accentColor : '#FFFFFF',
                textShadow: '0 4px 18px rgba(0,0,0,0.9)',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
