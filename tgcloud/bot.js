/**
 * SIMPLYYTR 5.0 — Telegram Serverless Control Plane (Bot API 10.5 + tgcloud)
 *
 * Features:
 *   - Bot API 10.5 private-chat Topic Sidebar (1 Topic = 1 Autonomous Channel)
 *   - Zero-YouTube-API RSS outlier alerts + Approve/Render inline controls
 *   - Dual GPU Worker Dispatcher (Modal L4 on-demand OR Kaggle T4x2 scheduled batch)
 *   - Direct YouTube Studio CSV drop-in -> Bandit weight update
 */

export function buildChannelTopicSettings() {
  return {
    method: 'setMySettings',
    payload: {
      has_topic_sidebar: true,
      callback_query_mode: 'message',
    },
  };
}

export function buildRenderDispatchPayload({
  jobId,
  channelId,
  channelMode,
  topicThreadId,
  computeBackend = 'MODAL_L4',
  scriptSpec,
}) {
  return {
    jobId,
    channelId,
    channelMode,
    topicThreadId,
    computeBackend: computeBackend === 'KAGGLE_T4X2' ? 'KAGGLE_T4X2' : 'MODAL_L4',
    voiceEngine: 'KOKORO_82M',
    videoEngine: computeBackend === 'MODAL_L4' ? 'LTX_2_5_PLUS_VEO_HOOK' : 'T4_FFMPEG_CINEMATIC',
    scriptSpec,
    dispatchedAt: new Date().toISOString(),
  };
}

export async function dispatchGpuBatch({ computeBackend = 'MODAL_L4', webhookUrl, payload, apiToken }) {
  if (!webhookUrl) {
    return { status: 'queued_for_kaggle_batch', computeBackend, jobId: payload?.jobId || null };
  }
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  return { status: res.ok ? 'dispatched' : 'error', httpStatus: res.status, computeBackend };
}
