import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { timingSafeEqualStr } from './crypto.mjs';

export const SESSION_COOKIE_NAME = 'simplyytr_session';

export function getCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Creates an HMAC-SHA256 signed session token: "<base64urlPayload>.<hexSig>"
 * Works both statelessly and when cross-checked against Prisma Session.tokenHash.
 */
export function createSignedSessionToken(payload, signingSecret) {
  const secret = (signingSecret || process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!secret) throw new Error('SESSION_SIGNING_SECRET is not configured');

  const exp = Math.floor(Date.now() / 1000) + (payload.ttlSeconds || 60 * 60 * 24 * 7);
  const body = {
    sub: payload.userId,
    email: payload.email,
    role: payload.role || 'OPERATOR',
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

/**
 * Verifies a signed session token and rejects expired or tampered tokens.
 */
export function verifySignedSessionToken(token, signingSecret) {
  const secret = (signingSecret || process.env.SESSION_SIGNING_SECRET || '').trim();
  if (!secret || typeof token !== 'string') return { valid: false, reason: 'MISSING_SECRET_OR_TOKEN' };

  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'MALFORMED_TOKEN' };

  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.sub || !parsed.exp) return { valid: false, reason: 'INVALID_PAYLOAD' };
    if (Math.floor(Date.now() / 1000) >= parsed.exp) {
      return { valid: false, reason: 'SESSION_EXPIRED' };
    }
    return { valid: true, session: parsed };
  } catch {
    return { valid: false, reason: 'UNPARSEABLE_PAYLOAD' };
  }
}

/**
 * Verifies CSRF headers on state-changing browser requests.
 */
export function verifyCsrfProtection(headers) {
  const get = (k) => (typeof headers.get === 'function' ? headers.get(k) : headers[k.toLowerCase()]);
  const secFetchSite = get('sec-fetch-site');
  const origin = get('origin');
  const host = get('host');

  if (secFetchSite === 'cross-site') {
    return { valid: false, reason: 'CROSS_SITE_REQUEST_FORBIDDEN' };
  }
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host !== host) return { valid: false, reason: 'ORIGIN_HOST_MISMATCH' };
    } catch {
      return { valid: false, reason: 'INVALID_ORIGIN_URL' };
    }
  }
  return { valid: true };
}

/**
 * Flow 1: Server-to-Server Worker / Cron Bearer Auth (fails closed).
 */
export function verifyWorkerAuth(request, envSecret) {
  const serverSecret = (envSecret || process.env.PIPELINE_SECRET || '').trim();
  if (!serverSecret) return { authenticated: false, reason: 'SERVER_SECRET_UNCONFIGURED' };

  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (authHeader) {
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() === 'bearer' && token && timingSafeEqualStr(token.trim(), serverSecret)) {
      return { authenticated: true, flow: 'worker' };
    }
    return { authenticated: false, reason: 'INVALID_BEARER_TOKEN' };
  }
  return { authenticated: false, reason: 'MISSING_WORKER_CREDENTIALS' };
}

/**
 * Flow 2: Real Browser / Telegram Mini App Session Cookie Auth (fails closed).
 */
export function verifyDashboardAuth(request, signingSecret) {
  const cookieHeader = request.headers.get('cookie');
  const token =
    getCookieValue(cookieHeader, `__Host-${SESSION_COOKIE_NAME}`) ||
    getCookieValue(cookieHeader, SESSION_COOKIE_NAME);

  if (!token) return { authenticated: false, flow: 'dashboard', reason: 'NO_ACTIVE_SESSION' };

  const verified = verifySignedSessionToken(token, signingSecret);
  if (!verified.valid) {
    return { authenticated: false, flow: 'dashboard', reason: verified.reason };
  }

  const method = (request.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = verifyCsrfProtection(request.headers);
    if (!csrf.valid) {
      return { authenticated: false, flow: 'dashboard', reason: csrf.reason };
    }
  }

  return { authenticated: true, flow: 'dashboard', session: verified.session };
}

/**
 * Unified gatekeeper for ALL privileged routes (replaces broken Phase 0 stub).
 */
export function verifyAuth(request, options = {}) {
  const worker = verifyWorkerAuth(request, options.pipelineSecret);
  if (worker.authenticated) return worker;

  const dashboard = verifyDashboardAuth(request, options.sessionSecret);
  if (dashboard.authenticated) return dashboard;

  return { authenticated: false, reason: dashboard.reason || worker.reason };
}
