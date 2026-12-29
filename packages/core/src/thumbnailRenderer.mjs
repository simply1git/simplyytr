import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * SIMPLYYTR 4.0 — Live 3-Variant Thumbnail Image Generator (1280x720 PNG)
 *
 * Primary: Google Imagen 3 / Gemini Image API (`IMAGE_GEN_MODEL`, default `imagen-3.0-generate-002`)
 * Zero-Cost Offline Fallback: Crisp 1280x720 high-contrast PNG via FFmpeg drawtext so every
 * Copy-to-YouTube Export Pack always includes 3 real uploadable PNG thumbnails.
 */

export async function generateThumbnailVariantPng({
  variantKey,
  overlayText,
  imagePrompt,
  outDir,
  bgHex = '0B0F19',
  accentHex = '38BDF8',
  apiKey = process.env.GEMINI_API_KEY,
  imageModel = process.env.IMAGE_GEN_MODEL || 'imagen-3.0-generate-002',
  fetchImpl = fetch,
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const safeName = String(variantKey || 'variant').replace(/[^a-zA-Z0-9_-]/g, '_');
  const outPath = path.join(outDir, `${safeName}_1280x720.png`);

  // 1. Live Imagen / Gemini Image Generation when API key is configured
  if (apiKey && apiKey.trim()) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        imageModel
      )}:predict?key=${encodeURIComponent(apiKey.trim())}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt: imagePrompt }],
          parameters: { sampleCount: 1, aspectRatio: '16:9' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
        if (b64) {
          fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
          return { variantKey, provider: imageModel, filePath: outPath, width: 1280, height: 720 };
        }
      }
    } catch {
      // Fall through cleanly to local deterministic FFmpeg 1280x720 PNG generator
    }
  }

  // 2. Deterministic high-contrast 1280x720 PNG fallback via FFmpeg
  const cleanText = String(overlayText || 'DEEP DIVE')
    .replace(/[:'"]/g, '')
    .slice(0, 22);
  const cleanBg = String(bgHex).replace(/^#/, '');
  const cleanAccent = String(accentHex).replace(/^#/, '');

  const fontCandidates =
    process.platform === 'win32'
      ? ['C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/segoeui.ttf']
      : [
          '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
          '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
          '/System/Library/Fonts/Helvetica.ttc',
        ];
  const foundFont = fontCandidates.find((p) => fs.existsSync(p));
  const fontOpt = foundFont ? `fontfile='${foundFont.replace(/\\/g, '/').replace(/:/g, '\\:')}':` : '';

  execFileSync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `color=c=0x${cleanBg}:s=1280x720:d=1`,
    '-vf',
    `drawbox=x=0:y=0:w=1280:h=24:color=0x${cleanAccent}:t=fill,drawtext=${fontOpt}expansion=none:text='${cleanText}':fontcolor=white:fontsize=112:x=(w-text_w)/2:y=(h-text_h)/2`,
    '-frames:v',
    '1',
    outPath,
  ]);

  return { variantKey, provider: 'FFMPEG_STUDIO_CARD', filePath: outPath, width: 1280, height: 720 };
}

/**
 * Generates all 3 Test & Compare PNG thumbnails for a packaging suite.
 */
export async function generateAllThumbnailPngs({ thumbnails = [], outDir, palette, apiKey, fetchImpl }) {
  const results = [];
  for (const t of thumbnails) {
    const rendered = await generateThumbnailVariantPng({
      variantKey: t.variantKey,
      overlayText: t.overlayText,
      imagePrompt: t.imagePrompt,
      outDir,
      bgHex: palette?.bg || '#0B0F19',
      accentHex: palette?.accent || '#38BDF8',
      apiKey,
      fetchImpl,
    });
    results.push({ ...t, ...rendered });
  }
  return results;
}
