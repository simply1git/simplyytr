/**
 * SIMPLYYTR — Autonomous Operation Policy & Source Grounding Unit Suite
 *
 * Verifies (no DB / no network required):
 *  1. HTML/JSON readable-text extraction preserves verbatim text for quote matching.
 *  2. Only claims whose quote appears verbatim in retrieved source bytes become
 *     verified:true / evidence_recorded, with an HMAC-signed retrieval receipt.
 *  3. Unmatched / missing quotes stay honest (never verified) and are never eligible
 *     for autonomous approval.
 *  4. Autonomy approval policy is fail-closed: requires explicit AUTONOMOUS mode,
 *     autoPilotEnabled=true, all gates passed, all claims verified, valid contract,
 *     and at least one claim.
 *  5. Content contract accepts APPROVED packages with receipt-verified claims and
 *     rejects APPROVED packages containing unverified claims.
 */

import assert from 'node:assert';
import {
  decodeHtmlEntities,
  extractReadableText,
  createGroundingDocumentFromBytes,
  verifyClaimAgainstDocuments,
  buildVerifiedClaims,
  evaluateAutonomyApproval,
  canAutoApprovePackage,
} from '../../apps/web/src/app/api/lib/sourceGrounding';
import { verifyReceiptSignature } from '../../apps/web/src/app/api/lib/sourceRetriever';
import { validateContentPackage } from '../../apps/web/src/app/api/lib/contentContract';

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

console.log('===============================================================');
console.log(' SIMPLYYTR — Autonomous Operation & Source Grounding Tests');
console.log('===============================================================\n');

const QUOTE = 'Orbital mechanics is the field of mechanics concerned with the motion of launched bodies under gravitational forces';

const WIKI_JSON = JSON.stringify({
  query: {
    pages: {
      '4242': {
        title: 'Orbital mechanics',
        extract: `${QUOTE}. It is a core discipline of astrodynamics.`
      }
    }
  }
});

const WIKI_DOC = createGroundingDocumentFromBytes({
  url: 'https://en.wikipedia.org/w/api.php?action=query&prop=extracts&titles=Orbital_mechanics&format=json',
  title: 'Orbital mechanics',
  publisher: 'Wikipedia',
  contentType: 'application/json; charset=utf-8',
  rawBuffer: Buffer.from(WIKI_JSON, 'utf8'),
});

// ─── Group 1: Text Extraction ───────────────────────────────
console.log('[Group 1: Readable Text Extraction]');

check('decodeHtmlEntities decodes named and numeric entities', () => {
  assert.strictEqual(decodeHtmlEntities('Space &amp; Rockets &#39;2026&#39; &#x2014; ok'), "Space & Rockets '2026' \u2014 ok");
});

check('extractReadableText extracts plain text from HTML and strips scripts/styles', () => {
  const html = `<html><head><title>Space &amp; Rockets</title><style>.x{color:red}</style><script>steal()</script></head><body><p>Rockets expel mass at high velocity.</p><p>This is Newton&#39;s third law.</p></body></html>`;
  const out = extractReadableText(html, 'text/html');
  assert.strictEqual(out.title, 'Space & Rockets');
  assert.ok(out.text.includes('Rockets expel mass at high velocity.'));
  assert.ok(out.text.includes("This is Newton's third law."));
  assert.ok(!out.text.includes('steal()'));
  assert.ok(!out.text.includes('color:red'));
});

check('extractReadableText extracts MediaWiki JSON extract and title', () => {
  const out = extractReadableText(WIKI_JSON, 'application/json; charset=utf-8');
  assert.strictEqual(out.title, 'Orbital mechanics');
  assert.ok(out.text.includes(QUOTE));
});

check('createGroundingDocumentFromBytes hashes raw bytes with SHA-256', () => {
  assert.match(WIKI_DOC.contentHash, /^[a-f0-9]{64}$/);
  assert.strictEqual(WIKI_DOC.httpStatus, 200);
  assert.strictEqual(WIKI_DOC.publisher, 'Wikipedia');
  assert.ok(WIKI_DOC.plainText.includes('core discipline of astrodynamics'));
});

// ─── Group 2: Verbatim Claim Verification ───────────────────
console.log('\n[Group 2: Verbatim Claim Verification & Receipts]');

const verifiedOutcome = verifyClaimAgainstDocuments(
  {
    id: 'claim-orbital-1',
    claimText: 'Orbital mechanics studies the motion of launched bodies under gravity.',
    sourceUrl: WIKI_DOC.url,
    exactQuote: QUOTE,
  },
  [WIKI_DOC]
);

check('Verbatim quote produces verified claim with evidence_recorded and SUCCESS', () => {
  assert.strictEqual(verifiedOutcome.verified, true);
  assert.strictEqual(verifiedOutcome.reason, 'verbatim_quote_verified');
  const c = verifiedOutcome.claim;
  assert.strictEqual(c.verified, true);
  assert.strictEqual(c.evidenceStatus, 'evidence_recorded');
  assert.strictEqual(c.retrievalStatus, 'SUCCESS');
  assert.strictEqual(c.excerptType, 'verbatim_quote');
  assert.strictEqual(c.supportingExcerpt, QUOTE);
  assert.strictEqual(c.sourceUrl, WIKI_DOC.url);
  assert.ok(c.retrievalReceipt, 'retrievalReceipt required');
  assert.strictEqual(c.retrievalReceipt.contentHash, WIKI_DOC.contentHash);
  assert.strictEqual(c.retrievalReceipt.claimId, 'claim-orbital-1');
  assert.strictEqual(c.retrievalReceipt.httpStatus, 200);
});

check('Retrieval receipt carries a valid HMAC signature', () => {
  const r = verifiedOutcome.claim.retrievalReceipt;
  assert.ok(r.receiptSignature && r.receiptSignature.length >= 32);
  assert.strictEqual(
    verifyReceiptSignature({
      receiptId: r.receiptId,
      claimId: r.claimId,
      url: r.url,
      contentHash: r.contentHash,
      httpStatus: r.httpStatus,
      receiptSignature: r.receiptSignature,
    }),
    true
  );
  assert.strictEqual(
    verifyReceiptSignature({
      receiptId: r.receiptId,
      claimId: 'tampered-claim-id',
      url: r.url,
      contentHash: r.contentHash,
      httpStatus: r.httpStatus,
      receiptSignature: r.receiptSignature,
    }),
    false
  );
});

check('Unmatched quote stays honestly unverified (never verified:true)', () => {
  const out = verifyClaimAgainstDocuments(
    {
      id: 'claim-fake-1',
      claimText: 'Rockets can travel faster than the speed of light.',
      sourceUrl: WIKI_DOC.url,
      exactQuote: 'Rockets can travel faster than the speed of light every single day',
    },
    [WIKI_DOC]
  );
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.reason, 'quote_not_matched');
  assert.strictEqual(out.claim.verified, false);
  assert.strictEqual(out.claim.evidenceStatus, 'source_located');
  assert.strictEqual(out.claim.excerptType, 'unmatched_excerpt');
  assert.strictEqual(out.claim.retrievalStatus, 'NOT_ATTEMPTED');
  assert.strictEqual(out.claim.retrievalReceipt, undefined);
});

check('Quote shorter than 15 characters is never verified', () => {
  const out = verifyClaimAgainstDocuments(
    {
      id: 'claim-short',
      claimText: 'Orbital mechanics is a field.',
      sourceUrl: WIKI_DOC.url,
      exactQuote: 'Orbital',
    },
    [WIKI_DOC]
  );
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.reason, 'quote_missing');
  assert.strictEqual(out.claim.verified, false);
});

check('No retrieved documents means no claim can be verified', () => {
  const set = buildVerifiedClaims(
    [{ id: 'claim-1', claimText: 'Some factual statement about orbit.', sourceUrl: WIKI_DOC.url, exactQuote: QUOTE }],
    []
  );
  assert.strictEqual(set.verifiedCount, 0);
  assert.strictEqual(set.allVerified, false);
  assert.strictEqual(set.claims[0].verified, false);
});

check('buildVerifiedClaims reports mixed verification honestly', () => {
  const set = buildVerifiedClaims(
    [
      { id: 'claim-good', claimText: 'Verified motion claim.', sourceUrl: WIKI_DOC.url, exactQuote: QUOTE },
      { id: 'claim-bad', claimText: 'Unverified claim.', sourceUrl: WIKI_DOC.url, exactQuote: 'Not in the source document at all.' },
    ],
    [WIKI_DOC]
  );
  assert.strictEqual(set.totalCount, 2);
  assert.strictEqual(set.verifiedCount, 1);
  assert.strictEqual(set.allVerified, false);
  assert.deepStrictEqual(set.claims.map(c => c.verified), [true, false]);
});

// ─── Group 3: Autonomy Policy (Fail-Closed) ─────────────────
console.log('\n[Group 3: Autonomy Approval Policy — Fail-Closed Defaults]');

const perfect = {
  passedAllGates: true,
  allClaimsVerified: true,
  contractValid: true,
  autonomyMode: 'AUTONOMOUS',
  autoPilotEnabled: true,
  totalClaims: 3,
};

check('AUTONOMOUS + autoPilot + all gates + all claims verified + valid contract approves', () => {
  assert.strictEqual(evaluateAutonomyApproval(perfect).autoApproved, true);
});

check('Default/undefined/SUPERVISED autonomyMode never auto-approves', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autonomyMode: undefined }).autoApproved, false);
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autonomyMode: null }).autoApproved, false);
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autonomyMode: 'SUPERVISED' }).autoApproved, false);
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autonomyMode: 'autonomous' }).autoApproved, false);
});

check('autoPilotEnabled=false blocks auto-approval even in AUTONOMOUS mode', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autoPilotEnabled: false }).autoApproved, false);
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, autoPilotEnabled: undefined }).autoApproved, false);
});

check('Failed quality gates block auto-approval', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, passedAllGates: false }).autoApproved, false);
});

check('Unverified claims block auto-approval', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, allClaimsVerified: false }).autoApproved, false);
});

check('Invalid content contract blocks auto-approval', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, contractValid: false }).autoApproved, false);
});

check('Zero claims block auto-approval', () => {
  assert.strictEqual(evaluateAutonomyApproval({ ...perfect, totalClaims: 0 }).autoApproved, false);
});

check('canAutoApprovePackage requires every claim to be receipt-backed', () => {
  const good = canAutoApprovePackage({
    pkg: { claims: [verifiedOutcome.claim] },
    passedAllGates: true,
    autonomyMode: 'AUTONOMOUS',
    autoPilotEnabled: true,
  });
  assert.strictEqual(good.autoApproved, true);

  const bad = canAutoApprovePackage({
    pkg: { claims: [verifiedOutcome.claim, { ...verifiedOutcome.claim, verified: false }] },
    passedAllGates: true,
    autonomyMode: 'AUTONOMOUS',
    autoPilotEnabled: true,
  });
  assert.strictEqual(bad.autoApproved, false);
});

// ─── Group 4: Contract Interplay ────────────────────────────
console.log('\n[Group 4: Content Contract Interplay]');

function buildTestPackage(claims, reviewStatus) {
  return {
    version: '1.0.0',
    topic: 'Orbital Mechanics',
    audience: 'Space science enthusiasts',
    targetProblem: 'How orbital mechanics explains satellite motion',
    proposedTitle: 'Orbital Mechanics Explained Simply',
    openingHook: 'Orbital mechanics explains how satellites move around Earth.',
    segments: [
      {
        id: 'seg-1',
        order: 1,
        text: 'Orbital mechanics explains how satellites move around Earth.',
        visualPlan: {
          sceneType: 'MOTION_GRAPHIC',
          description: 'Satellite orbit diagram around Earth',
          primaryText: 'ORBITAL MECHANICS',
          secondaryText: 'Gravity and velocity',
          assetSource: 'LOCAL_SCENE_GRAPHICS',
        },
      },
      {
        id: 'seg-2',
        order: 2,
        text: 'Orbital mechanics is governed by gravity and velocity, as described in the source document.',
        visualPlan: {
          sceneType: 'ORIGINAL_DIAGRAM',
          description: 'Gravitational force diagram',
          primaryText: 'GRAVITY',
          secondaryText: 'Centripetal balance',
          assetSource: 'ORIGINAL_DIAGRAM',
        },
      },
      {
        id: 'seg-3',
        order: 3,
        text: 'Review orbital mechanics sources and keep exploring.',
        visualPlan: {
          sceneType: 'MOTION_GRAPHIC',
          description: 'Closing orbital mechanics call to action',
          primaryText: 'KEEP EXPLORING',
          secondaryText: 'Follow for more',
          assetSource: 'LOCAL_SCENE_GRAPHICS',
        },
      },
    ],
    claims,
    callToAction: 'keep exploring',
    provenance: {
      source: 'Automated test fixture',
      generatorMode: 'AI_DIRECT',
      license: 'CC-BY-4.0',
      verified: true,
    },
    reviewStatus,
    qualityProfile: 'STANDARD',
  };
}

const unverifiedClaim = verifyClaimAgainstDocuments(
  {
    id: 'claim-unverified-1',
    claimText: 'Orbital planes are always perfectly circular.',
    sourceUrl: WIKI_DOC.url,
    exactQuote: 'This quote is definitely not present in the retrieved document text.',
  },
  [WIKI_DOC]
).claim;

check('APPROVED package with receipt-verified claim passes contract validation', () => {
  const res = validateContentPackage(buildTestPackage([verifiedOutcome.claim], 'APPROVED'));
  assert.strictEqual(res.valid, true, res.errors.join('; '));
});

check('APPROVED package with unverified claim is rejected by contract', () => {
  const res = validateContentPackage(buildTestPackage([unverifiedClaim], 'APPROVED'));
  assert.strictEqual(res.valid, false);
  assert.ok(res.errors.some(e => e.includes('Unverified claim')));
});

check('NEEDS_REVIEW package with unverified claim remains valid (held for operator)', () => {
  const res = validateContentPackage(buildTestPackage([unverifiedClaim], 'NEEDS_REVIEW'));
  assert.strictEqual(res.valid, true, res.errors.join('; '));
});

check('Forged receipt signature is rejected by contract', () => {
  const forged = structuredClone(verifiedOutcome.claim);
  forged.retrievalReceipt.receiptSignature = 'f'.repeat(64);
  const res = validateContentPackage(buildTestPackage([forged], 'APPROVED'));
  assert.strictEqual(res.valid, false);
  assert.ok(res.errors.some(e => e.includes('invalid or forged receiptSignature')));
});

console.log('\n===============================================================');
console.log(` Summary: ${passed} passed, ${failed} failed`);
console.log('===============================================================');
if (failed > 0) process.exit(1);
