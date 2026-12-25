import React from 'react';
import { Composition } from 'remotion';
import { LongFormPillar } from './compositions/LongFormPillar';
import { ShortFunnelClip } from './compositions/ShortFunnelClip';
import { ClippingBountyShort } from './compositions/ClippingBountyShort';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="LongFormPillar"
        component={LongFormPillar}
        durationInFrames={30 * 60}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: 'Autonomous Systems Architecture: 2026 Breakdown',
          channelName: 'Systems Forge',
          accentColor: '#38BDF8',
          chapters: [
            { title: 'The Bottleneck', statLabel: 'Latency Drop', statValue: 78 },
            { title: 'Core Architecture', statLabel: 'Throughput Gain', statValue: 92 },
            { title: 'Real Benchmarks', statLabel: 'Cost Reduction', statValue: 64 },
          ],
        }}
      />
      <Composition
        id="ShortFunnelClip"
        component={ShortFunnelClip}
        durationInFrames={30 * 35}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          hookBanner: 'MOST SYSTEMS FAIL HERE',
          relatedLongFormTitle: 'Autonomous Systems Architecture: 2026 Breakdown',
          accentColor: '#38BDF8',
          words: [
            { text: 'Most', startFrame: 0, endFrame: 12 },
            { text: 'engineers', startFrame: 12, endFrame: 26 },
            { text: 'miss', startFrame: 26, endFrame: 38 },
            { text: 'step', startFrame: 38, endFrame: 48 },
            { text: 'three.', startFrame: 48, endFrame: 65 },
          ],
        }}
      />
      <Composition
        id="ClippingBountyShort"
        component={ClippingBountyShort}
        durationInFrames={30 * 40}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          campaignBadge: '@creator // Official Clip',
          accentColor: '#22C55E',
          words: [
            { text: 'Here', startFrame: 0, endFrame: 10 },
            { text: 'is', startFrame: 10, endFrame: 18 },
            { text: 'the', startFrame: 18, endFrame: 26 },
            { text: 'exact', startFrame: 26, endFrame: 40 },
            { text: 'play.', startFrame: 40, endFrame: 58 },
          ],
        }}
      />
    </>
  );
};
