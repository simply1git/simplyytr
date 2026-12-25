'use client';

import { useEffect, useState } from 'react';

/**
 * SIMPLYYTR 3.0 — Telegram Mini App (TMA) Mobile Command Center
 * Authenticates seamlessly via Telegram WebApp `initData` HMAC-SHA256 verification
 * so the operator can approve drafts, monitor YPP progress, and trigger channels from Telegram.
 */
export default function TelegramMiniAppPage() {
  const [authState, setAuthState] = useState<'AUTHENTICATING' | 'READY' | 'GUEST'>('AUTHENTICATING');
  const [operatorName, setOperatorName] = useState<string>('Operator');

  useEffect(() => {
    const tg = (window as any)?.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      const initData = tg.initData;
      if (initData) {
        fetch('/api/auth/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data.authenticated) {
              setOperatorName(data.user?.first_name || 'Operator');
              setAuthState('READY');
            } else {
              setAuthState('GUEST');
            }
          })
          .catch(() => setAuthState('GUEST'));
        return;
      }
    }
    setAuthState('GUEST');
  }, []);

  return (
    <main style={{ maxWidth: 480, margin: '0 auto', padding: 16 }}>
      <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>SIMPLYYTR Mobile Command</h1>
      <p style={{ color: '#94A3B8', fontSize: 13, marginTop: 0 }}>
        Status: <strong>{authState}</strong> • User: {operatorName}
      </p>
      <div style={{ background: '#111827', borderRadius: 12, padding: 16, border: '1px solid #1F2937' }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Quick Actions</h2>
        <ul style={{ paddingLeft: 18, color: '#CBD5E1', fontSize: 14, lineHeight: 1.7 }}>
          <li>Approve queued Long-Form Pillars & 4x Funnel Shorts</li>
          <li>Track YPP 4,000 Watch-Hour & 1,000 Sub Progress</li>
          <li>Cross-post Short teasers to Telegram Community &quot;For You&quot; Feed</li>
          <li>Launch new Autonomous Channel Blueprints</li>
        </ul>
      </div>
    </main>
  );
}
