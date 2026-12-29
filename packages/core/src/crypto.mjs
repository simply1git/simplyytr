import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const ENCRYPTION_VERSION = 'v1';

/**
 * Constant-time string comparison resistant to length/timing side channels.
 */
export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Derives a 32-byte AES-256 key from a 64-char hex string or arbitrary passphrase.
 */
function resolveAesKey(keyMaterial) {
  const raw = (keyMaterial || process.env.TOKEN_ENCRYPTION_KEY || '').trim();
  if (!raw) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not configured. Refusing to store/read tokens without encryption.');
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts sensitive strings (e.g., YouTube OAuth refresh/access tokens) using AES-256-GCM.
 * Format: "v1:<ivHex>:<authTagHex>:<cipherHex>"
 */
export function encryptSecret(plaintext, keyMaterial) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('Cannot encrypt empty secret');
  }
  const key = resolveAesKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTION_VERSION}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts an AES-256-GCM payload produced by encryptSecret().
 */
export function decryptSecret(payload, keyMaterial) {
  if (typeof payload !== 'string' || !payload.startsWith(`${ENCRYPTION_VERSION}:`)) {
    throw new Error('Invalid encrypted secret format');
  }
  const parts = payload.split(':');
  if (parts.length !== 4) {
    throw new Error('Corrupted encrypted secret envelope');
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const key = resolveAesKey(keyMaterial);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Hashes an operator password with scrypt + random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifies an operator password against a stored scrypt hash.
 */
export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const actualHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return timingSafeEqualStr(actualHex, expectedHex);
}

/**
 * Computes SHA-256 hex digest (used for storing session token hashes in DB).
 */
export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}
