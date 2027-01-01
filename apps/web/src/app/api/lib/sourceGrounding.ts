/**
 * SIMPLYYTR — Autonomous Source Grounding & Evidence Verification
 *
 * Bridges the gap between LLM claim extraction and the strict evidence contract:
 *   1. Resolves real, citable source documents for a topic (signal URL first, then
 *      Wikipedia API fallback) using the SSRF-safe fetcher from sourceRetriever.
 *   2. Extracts readable plain text from retrieved bytes and hashes the raw bytes.
 *   3. Verifies each claim's exact quote verbatim against the retrieved text and
 *      mints an HMAC-signed retrieval receipt bound to the claim + response bytes.
 *
 * Honesty guarantees:
 *   - A claim is only marked `verified: true` when its quote is a verbatim substring
 *     of bytes actually retrieved from the claimed source URL.
 *   - Claims that cannot be verified stay honest (`source_located` / `unverified`)
 *     and are never eligible for autonomous approval.
 *   - No claim is ever silently relabeled as `operator_reviewed`.
 */

import crypto from 'node:crypto';
import { fetchSafe, normalizeExtractedText, verifyQuoteInText, computeReceiptSignature } from './sourceRetriever';
import type { FactualClaim, ContentPackage } from './contentContract';

export interface GroundingDocument {
  url: string;
  title: string;
  publisher: string;
  httpStatus: number;
  contentType: string;
  contentHash: string;
  retrievedAt: string;
  rawBuffer: Buffer;
  plainText: string;
}

export interface ClaimDraft {
  id: string;
  claimText: string;
  sourceRef?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  exactQuote?: string;
  supportingExcerpt?: string;
}

export interface VerifiedClaimOutcome {
  claim: FactualClaim;
  verified: boolean;
  reason: string;
}

export interface VerifiedClaimSet {
  claims: FactualClaim[];
  verifiedCount: number;
  totalCount: number;
  allVerified: boolean;
  evidenceSourceUrls: string[];
}

const MAX_DOC_BYTES = 2 * 1024 * 1024;
const DOC_FETCH_TIMEOUT_MS = 8000;
const MIN_VERBATIM_QUOTE_CHARS = 15; // contentContract requires supportingExcerpt >= 15 chars
const MIN_WIKI_DOC_CHARS = 400;

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  rsquo: '\u2019',
  lsquo: '\u2018',
  ldquo: '\u201c',
  rdquo: '\u201d',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
};

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[String(name).toLowerCase()] ?? m);
}

export interface ExtractedReadableText {
  title?: string;
  text: string;
}

/**
 * Extracts readable plain text from HTML or JSON API payloads.
 * Preserves original case/punctuation so verbatim quotes remain exact.
 */
export function extractReadableText(rawBody: string, contentType: string = 'text/html'): ExtractedReadableText {
  const ct = (contentType || '').toLowerCase();

  if (ct.includes('json')) {
    try {
      const parsed = JSON.parse(rawBody);
      // MediaWiki action API extract shape
      const pages = parsed?.query?.pages;
      if (pages && typeof pages === 'object') {
        const firstKey = Object.keys(pages)[0];
        const page = firstKey ? pages[firstKey] : null;
        if (page && typeof page.extract === 'string') {
          return {
            title: typeof page.title === 'string' ? page.title : undefined,
            text: page.extract.replace(/\s+/g, ' ').trim(),
          };
        }
      }
      // Wikipedia REST summary shape
      if (typeof parsed?.extract === 'string') {
        return {
          title: typeof parsed?.title === 'string' ? parsed.title : undefined,
          text: parsed.extract.replace(/\s+/g, ' ').trim(),
        };
      }
      return { text: '' };
    } catch {
      return { text: '' };
    }
  }

  if (ct.includes('text/plain')) {
    return { text: rawBody.replace(/\s+/g, ' ').trim() };
  }

  const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : undefined;

  const text = decodeHtmlEntities(
    rawBody
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|br)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { title, text };
}

/**
 * Builds a GroundingDocument from already-retrieved bytes (also used by tests).
 */
export function createGroundingDocumentFromBytes(input: {
  url: string;
  title?: string;
  publisher?: string;
  httpStatus?: number;
  contentType?: string;
  rawBuffer: Buffer;
  retrievedAt?: string;
}): GroundingDocument {
  const rawBuffer = input.rawBuffer;
  const contentType = input.contentType || 'text/html';
  const extracted = extractReadableText(rawBuffer.toString('utf8'), contentType);
  let hostname = '';
  try {
    hostname = new URL(input.url).hostname.replace(/^www\./, '');
  } catch {
    hostname = '';
  }
  return {
    url: input.url,
    title: input.title || extracted.title || hostname || input.url,
    publisher: input.publisher || hostname,
    httpStatus: input.httpStatus ?? 200,
    contentType,
    contentHash: crypto.createHash('sha256').update(rawBuffer).digest('hex'),
    retrievedAt: input.retrievedAt || new Date().toISOString(),
    rawBuffer,
    plainText: extracted.text,
  };
}

async function fetchGroundingDocument(url: string, titleHint?: string): Promise<GroundingDocument | null> {
  try {
    const res = await fetchSafe(url, { timeoutMs: DOC_FETCH_TIMEOUT_MS, maxSizeBytes: MAX_DOC_BYTES });
    if (res.status < 200 || res.status >= 300 || !res.buffer || res.buffer.length === 0) return null;
    const doc = createGroundingDocumentFromBytes({
      url,
      title: titleHint,
      httpStatus: res.status,
      contentType: res.contentType,
      rawBuffer: res.buffer,
    });
    if (!doc.plainText || doc.plainText.length < MIN_WIKI_DOC_CHARS) return null;
    return doc;
  } catch {
    return null;
  }
}

async function fetchJsonSafe(url: string): Promise<any | null> {
  try {
    const res = await fetchSafe(url, { timeoutMs: DOC_FETCH_TIMEOUT_MS, maxSizeBytes: MAX_DOC_BYTES });
    if (res.status < 200 || res.status >= 300) return null;
    return JSON.parse(res.buffer.toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Resolves a Wikipedia article for the topic: searches for the best matching
 * article title, then retrieves its plain-text extract from the MediaWiki API.
 * The receipt URL is the exact API URL that was fetched.
 */
async function resolveWikipediaDocument(topic: string): Promise<GroundingDocument | null> {
  const cleanTopic = topic.replace(/[#@]/g, '').trim().slice(0, 200);
  if (!cleanTopic) return null;

  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanTopic)}&srlimit=1&format=json`;
  const searchJson = await fetchJsonSafe(searchUrl);
  const title: string | undefined = searchJson?.query?.search?.[0]?.title;
  if (!title) return null;

  const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}&format=json`;
  const doc = await fetchGroundingDocument(extractUrl, title);
  if (!doc) return null;
  try {
    const json = JSON.parse(doc.rawBuffer.toString('utf8'));
    const pages = json?.query?.pages || {};
    const firstKey = Object.keys(pages)[0];
    const page = firstKey ? pages[firstKey] : null;
    if (page && typeof page.title === 'string') {
      doc.title = `Wikipedia: ${page.title}`;
    }
    doc.publisher = 'Wikipedia';
  } catch {
    // keep defaults
  }
  return doc;
}

/**
 * Resolves up to two grounding documents for a topic:
 *   1. The trend signal's own URL (if any) when it yields readable text.
 *   2. A Wikipedia article matching the topic (clean plain-text API extract).
 * Never throws; returns [] when no source can be retrieved (fail-closed).
 */
export async function resolveTopicGroundingDocuments(
  topic: string,
  sourceSignal?: { url?: string; title?: string; summary?: string }
): Promise<GroundingDocument[]> {
  const docs: GroundingDocument[] = [];
  const seen = new Set<string>();

  if (sourceSignal?.url && /^https?:\/\//i.test(sourceSignal.url)) {
    const direct = await fetchGroundingDocument(sourceSignal.url, sourceSignal.title || topic);
    if (direct && !seen.has(direct.url)) {
      docs.push(direct);
      seen.add(direct.url);
    }
  }

  if (docs.length === 0 || docs.every(d => d.publisher !== 'Wikipedia')) {
    const wiki = await resolveWikipediaDocument(topic);
    if (wiki && !seen.has(wiki.url)) {
      docs.push(wiki);
      seen.add(wiki.url);
    }
  }

  return docs;
}

/**
 * Builds the grounding context block supplied to the evidence-graph LLM prompt.
 * Text is bounded to keep prompts within model limits.
 */
export function formatGroundingDocsForPrompt(
  docs: Array<{ url: string; title: string; plainText?: string; text?: string }>,
  maxCharsPerDoc: number = 7000
): string {
  if (!docs || docs.length === 0) return '';
  return docs
    .map((d, i) => {
      const body = (d.plainText ?? d.text ?? '').slice(0, maxCharsPerDoc).trim();
      return `--- DOCUMENT ${i + 1} ---\nURL: ${d.url}\nTITLE: ${d.title}\nTEXT:\n${body}\n--- END DOCUMENT ${i + 1} ---`;
    })
    .join('\n\n');
}

/**
 * Verifies a single extracted claim draft against retrieved grounding documents.
 * A claim is verified only if its quote (>= 15 chars) appears verbatim in a
 * retrieved document's plain text. Receipts are HMAC-signed with PIPELINE_SECRET.
 */
export function verifyClaimAgainstDocuments(
  draft: ClaimDraft,
  docs: GroundingDocument[]
): VerifiedClaimOutcome {
  const quote = (draft.exactQuote || draft.supportingExcerpt || '').trim();
  const claimId = draft.id || `claim-${crypto.randomUUID().slice(0, 8)}`;
  const baseClaimText = (draft.claimText || '').trim();

  const orderedDocs = (() => {
    if (!docs || docs.length === 0) return [];
    if (draft.sourceUrl) {
      const match = docs.find(d => d.url === draft.sourceUrl);
      if (match) return [match, ...docs.filter(d => d !== match)];
    }
    return docs;
  })();

  if (quote.length >= MIN_VERBATIM_QUOTE_CHARS) {
    for (const doc of orderedDocs) {
      const normalizedSource = normalizeExtractedText(doc.plainText);
      if (verifyQuoteInText(quote, normalizedSource)) {
        const receiptId = `rcpt_${crypto.randomUUID()}`;
        const receiptBase = {
          receiptId,
          claimId,
          url: doc.url,
          contentHash: doc.contentHash,
          httpStatus: doc.httpStatus,
        };
        const receiptSignature = computeReceiptSignature(receiptBase);
        const verifiedClaim: FactualClaim = {
          id: claimId,
          claimText: baseClaimText || quote.slice(0, 180),
          sourceRef: `${doc.publisher || 'Source'}: ${doc.title}`.slice(0, 200),
          sourceUrl: doc.url,
          verified: true,
          evidenceStatus: 'evidence_recorded',
          supportingExcerpt: quote,
          excerptType: 'verbatim_quote',
          retrievalStatus: 'SUCCESS',
          retrievalReceipt: {
            receiptId,
            url: doc.url,
            retrievedAt: doc.retrievedAt,
            httpStatus: doc.httpStatus,
            contentType: doc.contentType || 'text/html',
            contentHash: doc.contentHash,
            claimId,
            receiptSignature,
          },
          verificationNotes: `Verbatim quote matched against retrieved source bytes (SHA-256 ${doc.contentHash.slice(0, 16)}..., HTTP ${doc.httpStatus}).`,
        };
        return { claim: verifiedClaim, verified: true, reason: 'verbatim_quote_verified' };
      }
    }
  }

  // Not verifiable: remain honest, never claim verified
  const hasValidSource = typeof draft.sourceUrl === 'string' && /^https?:\/\//i.test(draft.sourceUrl) && draft.sourceUrl.length >= 8;
  const unverifiedClaim: FactualClaim = {
    id: claimId,
    claimText: baseClaimText || 'Unverified claim',
    sourceRef: (draft.sourceRef || draft.sourceTitle || (hasValidSource ? draft.sourceUrl! : 'Research Signal')).slice(0, 200),
    sourceUrl: hasValidSource ? draft.sourceUrl! : '',
    verified: false,
    evidenceStatus: hasValidSource ? 'source_located' : 'unverified',
    supportingExcerpt: quote || undefined,
    excerptType: 'unmatched_excerpt',
    retrievalStatus: 'NOT_ATTEMPTED',
    verificationNotes:
      quote.length < MIN_VERBATIM_QUOTE_CHARS
        ? 'No verbatim quote (minimum 15 characters) available for autonomous verification; operator review required.'
        : `Quote could not be matched verbatim in ${orderedDocs.length} retrieved source document(s); operator review required.`,
  };
  return { claim: unverifiedClaim, verified: false, reason: quote.length < MIN_VERBATIM_QUOTE_CHARS ? 'quote_missing' : 'quote_not_matched' };
}

export function buildVerifiedClaims(
  drafts: ClaimDraft[],
  docs: GroundingDocument[]
): VerifiedClaimSet {
  const outcomes = drafts.map(d => verifyClaimAgainstDocuments(d, docs));
  const claims = outcomes.map(o => o.claim);
  const verifiedCount = outcomes.filter(o => o.verified).length;
  return {
    claims,
    verifiedCount,
    totalCount: outcomes.length,
    allVerified: outcomes.length > 0 && verifiedCount === outcomes.length,
    evidenceSourceUrls: docs.map(d => d.url),
  };
}

export interface AutonomyApprovalInput {
  passedAllGates: boolean;
  allClaimsVerified: boolean;
  contractValid: boolean;
  autonomyMode?: string | null;
  autoPilotEnabled?: boolean | null;
  totalClaims?: number;
}

export interface AutonomyApprovalDecision {
  autoApproved: boolean;
  reason: string;
}

/**
 * Pure policy gate for autonomous auto-approval.
 * Fail-closed: requires explicit opt-in `autonomyMode === 'AUTONOMOUS'`,
 * `autoPilotEnabled === true`, all quality gates passed, a valid contract, and
 * every factual claim verbatim-verified against retrieved source bytes.
 */
export function evaluateAutonomyApproval(input: AutonomyApprovalInput): AutonomyApprovalDecision {
  if (input.autonomyMode !== 'AUTONOMOUS') {
    return { autoApproved: false, reason: 'autonomyMode is not AUTONOMOUS (safe default: operator approval required)' };
  }
  if (input.autoPilotEnabled !== true) {
    return { autoApproved: false, reason: 'autoPilotEnabled is false (autonomous pipeline is not enabled)' };
  }
  if (!input.passedAllGates) {
    return { autoApproved: false, reason: 'One or more quality gates did not pass' };
  }
  if (input.totalClaims !== undefined && input.totalClaims <= 0) {
    return { autoApproved: false, reason: 'No factual claims available for evidence verification' };
  }
  if (!input.allClaimsVerified) {
    return { autoApproved: false, reason: 'Not all factual claims are verbatim-verified against retrieved sources' };
  }
  if (!input.contractValid) {
    return { autoApproved: false, reason: 'Content package failed strict content contract validation' };
  }
  return { autoApproved: true, reason: 'All gates passed and every claim is verbatim-verified against retrieved sources' };
}

/**
 * Convenience helper for callers that hold a candidate ContentPackage:
 * performs pure policy evaluation (contract validity must be checked separately).
 */
export function canAutoApprovePackage(input: {
  pkg: Pick<ContentPackage, 'claims'>;
  passedAllGates: boolean;
  autonomyMode?: string | null;
  autoPilotEnabled?: boolean | null;
}): AutonomyApprovalDecision {
  const claims = input.pkg.claims || [];
  const allVerified = claims.length > 0 && claims.every(
    c => c.verified === true && c.evidenceStatus === 'evidence_recorded' && !!c.retrievalReceipt
  );
  return evaluateAutonomyApproval({
    passedAllGates: input.passedAllGates,
    allClaimsVerified: allVerified,
    contractValid: true,
    autonomyMode: input.autonomyMode,
    autoPilotEnabled: input.autoPilotEnabled,
    totalClaims: claims.length,
  });
}
