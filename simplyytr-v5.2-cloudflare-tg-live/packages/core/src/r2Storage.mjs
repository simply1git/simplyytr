import fs from 'node:fs';
import path from 'node:path';

/**
 * SIMPLYYTR 3.5 — Unified Storage Layer (Cloudflare R2 CDN + Local Data Fallback)
 * Keeps media cleanly inside DATA_DIR or publishes to Cloudflare R2 when credentials are present.
 */
export function isR2Configured(env = process.env) {
  return Boolean(
    env.R2_ACCOUNT_ID?.trim() &&
      env.R2_ACCESS_KEY_ID?.trim() &&
      env.R2_SECRET_ACCESS_KEY?.trim() &&
      env.R2_BUCKET_NAME?.trim()
  );
}

export function buildPublicMediaUrl(objectKey, env = process.env) {
  const cleanKey = String(objectKey || '').replace(/^\/+/, '');
  if (isR2Configured(env) && env.R2_PUBLIC_URL?.trim()) {
    return `${env.R2_PUBLIC_URL.trim().replace(/\/+$/, '')}/${cleanKey}`;
  }
  return `/api/media/${encodeURIComponent(cleanKey)}`;
}

export function saveLocalMediaArtifact({ sourceFilePath, objectKey, dataDir = process.env.DATA_DIR || '/app/data' }) {
  const safeKey = path.basename(String(objectKey || 'artifact.mp4'));
  const targetDir = path.resolve(dataDir, 'published');
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, safeKey);
  fs.copyFileSync(sourceFilePath, targetPath);
  return {
    storage: 'LOCAL_DATA_DIR',
    localPath: targetPath,
    publicUrl: buildPublicMediaUrl(safeKey),
  };
}
