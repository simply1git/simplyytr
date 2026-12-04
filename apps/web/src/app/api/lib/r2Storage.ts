/**
 * Optional Cloudflare R2 / S3-compatible Artifact Storage Helper.
 * Keeps cloud object storage completely optional: returns null cleanly when R2_* env vars
 * are absent so local-first deployments and VPS volumes work without external billing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

export interface R2UploadResult {
  uploaded: boolean;
  key: string;
  url: string | null;
  error?: string;
}

export function isR2Configured(): boolean {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return false;
  if (
    accountId.includes('your_') ||
    accessKeyId.includes('your_') ||
    secretAccessKey.includes('your_')
  ) {
    return false;
  }
  return true;
}

function createR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID!.trim();
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
    },
  });
}

function inferContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.srt' || ext === '.ass') return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

export async function uploadLocalFileToR2(
  localFilePath: string,
  objectKey: string
): Promise<R2UploadResult> {
  if (!isR2Configured()) {
    return {
      uploaded: false,
      key: objectKey,
      url: null,
      error: 'R2_UNCONFIGURED',
    };
  }

  if (!fs.existsSync(localFilePath)) {
    return {
      uploaded: false,
      key: objectKey,
      url: null,
      error: `Local file not found: ${localFilePath}`,
    };
  }

  const bucket = process.env.R2_BUCKET_NAME!.trim();
  const publicBase = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  const safeKey = objectKey.replace(/^\/+/, '');

  try {
    const client = createR2Client();
    const body = fs.readFileSync(localFilePath);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: safeKey,
        Body: body,
        ContentType: inferContentType(localFilePath),
      })
    );

    const publicUrl = publicBase && !publicBase.includes('pub-xxxx')
      ? `${publicBase}/${safeKey}`
      : null;

    return {
      uploaded: true,
      key: safeKey,
      url: publicUrl,
    };
  } catch (err: any) {
    console.warn('[R2Storage] Upload failed, falling back to local URL:', err?.message || err);
    return {
      uploaded: false,
      key: safeKey,
      url: null,
      error: String(err?.message || err),
    };
  }
}
