"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { YouTubeAuthStatus } from "./types";

interface SystemComplianceLabProps {
  jobs: any[];
  statusCounts: any;
  dbStatus: "CONNECTED" | "OFFLINE" | "CHECKING";
  settings: any;
  youtubeAuth?: YouTubeAuthStatus;
  onUpdateSettings: (next: any) => void;
  onSaveSettings: (e?: React.FormEvent) => Promise<void>;
  telemetryLogs: any[];
  workerTelemetry: any;
  onRefreshJobs: () => void;
  onControlAction: (action: "start" | "stop" | "clear", mode?: string) => Promise<void>;
  onTriggerJob: (profile: "STANDARD" | "CINEMATIC_PRO") => Promise<void>;
  onRunLocalRender: (jobId: string, profile: "STANDARD" | "CINEMATIC_PRO") => Promise<void>;
  onPublishJob: (jobId: string) => Promise<void>;
  onRefreshLogs: () => void;
  onClearLogs: () => void;
  onPingDiagnostic: () => void;
  loading: boolean;
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "READY":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";
    case "UPLOADED":
      return "bg-purple-500/15 text-purple-300 border-purple-500/35";
    case "UPLOADING":
    case "RENDERING":
      return "bg-cyan-500/15 text-cyan-300 border-cyan-500/35";
    case "FAILED":
      return "bg-rose-500/15 text-rose-300 border-rose-500/35";
    default:
      return "bg-amber-500/15 text-amber-300 border-amber-500/35";
  }
}

export function SystemComplianceLab({
  jobs,
  statusCounts,
  dbStatus,
  settings,
  youtubeAuth,
  onUpdateSettings,
  onSaveSettings,
  telemetryLogs,
  workerTelemetry,
  onRefreshJobs,
  onControlAction,
  onTriggerJob,
  onRunLocalRender,
  onPublishJob,
  onRefreshLogs,
  onClearLogs,
  onPingDiagnostic,
  loading,
}: SystemComplianceLabProps) {
  const [subTab, setSubTab] = useState<"JOBS" | "COMPLIANCE" | "LOGS" | "SETTINGS">("JOBS");
  const [qualityProfile, setQualityProfile] = useState<"STANDARD" | "CINEMATIC_PRO">("CINEMATIC_PRO");
  const [complianceInput, setComplianceInput] = useState(
    "We broke through limiting beliefs and built extreme discipline over 93 hours."
  );
  const [complianceResult, setComplianceResult] = useState<any>(null);
  const [inspectJob, setInspectJob] = useState<any | null>(null);
  const [inspectTab, setInspectTab] = useState<"PREVIEW" | "QUALITY" | "SUBTITLES" | "EDP" | "PROVENANCE" | "METADATA">("PREVIEW");
  const [rawJsonView, setRawJsonView] = useState(false);
  const [fullSizeImage, setFullSizeImage] = useState<string | null>(null);
  const [watchVideoUrl, setWatchVideoUrl] = useState<string | null>(null);
  const [logLevelFilter, setLogLevelFilter] = useState("ALL");

  const readyCount = jobs.filter((j) => j.status === "READY").length;
  const uploadedCount = jobs.filter((j) => j.status === "UPLOADED").length;
  const avgRisk = jobs.length > 0
    ? (jobs.reduce((acc, j) => acc + Number(j.contentIdRiskScore || 0), 0) / jobs.length).toFixed(1)
    : "0.0";

  const runComplianceScan = async () => {
    try {
      const res = await fetch("/api/compliance/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: complianceInput }),
      });
      const data = await res.json();
      if (data.success) {
        setComplianceResult(data);
        toast.success("Compliance scan complete");
      } else {
        toast.error(data.error || "Scan failed");
      }
    } catch {
      toast.error("Failed to run compliance scan");
    }
  };

  const sanitizeError = (msg?: string) => {
    if (!msg) return "No diagnostic failure details provided.";
    return msg
      .replace(/[a-zA-Z]:\\[^\s"']+/g, "[local_path]")
      .replace(/\/(?:[a-zA-Z0-9_\-\.]+\/)+[a-zA-Z0-9_\-\.]+/g, "[local_path]");
  };

  const availableVoices = Array.isArray(settings.availableVoices)
    ? settings.availableVoices
    : typeof settings.availableVoices === "string"
    ? (() => {
        try {
          return JSON.parse(settings.availableVoices);
        } catch {
          return [];
        }
      })()
    : [];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-7xl mx-auto w-full">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sora tracking-tight flex items-center gap-2.5">
            <span className="material-symbols-outlined text-cyan-400 text-[26px]">verified_user</span>
            Cloud Runtime, Queue &amp; Compliance Lab
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Audit queue, YouTube OAuth 2.0 readiness, Content ID scanner, and 24/7 cloud daemon settings.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#11131A] border border-white/[0.08] overflow-x-auto">
          {(
            [
              { id: "JOBS", label: `Queue (${jobs.length})`, icon: "table_chart" },
              { id: "COMPLIANCE", label: "Compliance", icon: "security" },
              { id: "LOGS", label: "Telemetry Logs", icon: "terminal" },
              { id: "SETTINGS", label: "Cloud & Settings", icon: "cloud_done" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                subTab === t.id ? "bg-white/12 text-white border border-white/10" : "text-zinc-400 hover:text-white border border-transparent"
              }`}
            >
              <span className="material-symbols-outlined text-[15px] text-cyan-400">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Total Jobs</span>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{jobs.length}</p>
          <p className="text-[11px] text-zinc-400 mt-0.5">PostgreSQL Pipeline</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Ready for Publish</span>
          <p className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">{readyCount}</p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Awaiting audit or schedule</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Published to YouTube</span>
          <p className="text-2xl font-black text-purple-400 mt-1 tabular-nums">{uploadedCount}</p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Data API v3 uploads</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08]">
          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Avg Ad-Safe Risk</span>
          <p className="text-2xl font-black text-cyan-400 mt-1 tabular-nums">{avgRisk}%</p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Lexicon safety score</p>
        </div>
      </div>

      {/* SUBTAB 1: PIPELINE QUEUE */}
      {subTab === "JOBS" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#11131A] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onControlAction("start", "all")}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/35 text-xs font-bold cursor-pointer"
              >
                Start Queue
              </button>
              <button
                type="button"
                onClick={() => onControlAction("stop", "all")}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35 text-xs font-bold cursor-pointer"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={() => onTriggerJob(qualityProfile)}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-cyan-500 text-black text-xs font-extrabold hover:bg-cyan-400 cursor-pointer"
              >
                Trigger 1 Job
              </button>
              <select
                id="system-quality-profile"
                name="system-quality-profile"
                aria-label="Job quality profile"
                value={qualityProfile}
                onChange={(e) => setQualityProfile(e.target.value as any)}
                className="h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white"
              >
                <option value="CINEMATIC_PRO">Profile: CINEMATIC_PRO</option>
                <option value="STANDARD">Profile: STANDARD</option>
              </select>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
              <span>DB: {dbStatus}</span>
              <span>Pending: {statusCounts?.PENDING ?? 0}</span>
              <span>Completed: {statusCounts?.COMPLETED ?? 0}</span>
              <button
                type="button"
                onClick={onRefreshJobs}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white cursor-pointer"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#11131A] border border-white/[0.08] overflow-hidden">
            {jobs.length === 0 ? (
              <div className="p-10 text-center text-xs font-mono text-zinc-400">
                No jobs in PostgreSQL queue yet. Queue a clip from Studio → Publish or trigger a topic job above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="bg-black/50 border-b border-white/[0.08] text-zinc-400 text-[10px] uppercase">
                    <tr>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Topic / Title</th>
                      <th className="p-3.5">Profile</th>
                      <th className="p-3.5">Risk</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {jobs.map((job) => (
                      <tr key={job.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getStatusBadgeClass(job.status)}`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="p-3.5 max-w-md">
                          <div className="font-bold text-white truncate">{job.generatedTitle || job.topic}</div>
                          <div className="text-[10px] text-zinc-400">ID: {job.id.slice(-8)}</div>
                        </td>
                        <td className="p-3.5 text-zinc-300">{job.qualityProfile || "STANDARD"}</td>
                        <td className="p-3.5 text-emerald-400 tabular-nums">{(job.contentIdRiskScore || 0).toFixed(1)}%</td>
                        <td className="p-3.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectJob(job);
                              setInspectTab("PREVIEW");
                              setRawJsonView(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-[11px] font-bold cursor-pointer"
                          >
                            Inspect
                          </button>
                          {(job.status === "SCRIPTED" || job.status === "NEEDS_REVIEW" || job.status === "FAILED") && (
                            <button
                              type="button"
                              onClick={() => onRunLocalRender(job.id, qualityProfile)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[11px] font-bold cursor-pointer"
                            >
                              Render Local
                            </button>
                          )}
                          {job.videoUrl && (
                            <button
                              type="button"
                              onClick={() => setWatchVideoUrl(job.videoUrl)}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Watch
                            </button>
                          )}
                          {job.status === "READY" && job.videoUrl && !job.publishedYoutubeId && (
                            <button
                              type="button"
                              onClick={() => onPublishJob(job.id)}
                              className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-300 border border-purple-500/35 text-[11px] font-bold cursor-pointer"
                            >
                              Publish
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: COMPLIANCE SANDBOX */}
      {subTab === "COMPLIANCE" && (
        <div className="p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-4">
          <h2 className="text-sm font-bold text-white font-sora">Content ID &amp; Ad-Safe Lexicon Sandbox</h2>
          <textarea
            id="compliance-sandbox-input"
            name="compliance-sandbox-input"
            aria-label="Script text for Content ID and ad-safe scanning"
            rows={4}
            value={complianceInput}
            onChange={(e) => setComplianceInput(e.target.value)}
            className="w-full p-3 rounded-xl bg-black/50 border border-white/[0.1] font-mono text-xs text-white outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            onClick={runComplianceScan}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs cursor-pointer"
          >
            Execute Compliance Scan
          </button>

          {complianceResult && (
            <div className="p-4 rounded-xl bg-black/45 border border-white/[0.08] space-y-2 font-mono text-xs">
              <div className="flex justify-between">
                <span>
                  RISK SCORE: <strong className="text-emerald-400">{complianceResult.riskScore}%</strong>
                </span>
                <span>
                  REPLACEMENTS: <strong className="text-cyan-300">{complianceResult.replacements?.length || 0}</strong>
                </span>
              </div>
              <p className="p-3 rounded-lg bg-[#12131C] border border-emerald-500/30 text-emerald-300">
                {complianceResult.cleanText}
              </p>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: SYSTEM TELEMETRY LOGS */}
      {subTab === "LOGS" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#11131A] border border-white/[0.08]">
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="text-zinc-400">
                Worker: <strong className="text-white">{workerTelemetry?.status || "Standby"}</strong>
              </span>
              <select
                id="telemetry-level-filter"
                name="telemetry-level-filter"
                aria-label="Filter telemetry log levels"
                value={logLevelFilter}
                onChange={(e) => setLogLevelFilter(e.target.value)}
                className="h-7 px-2 rounded bg-black/50 border border-white/10 text-zinc-300"
              >
                <option value="ALL">ALL LEVELS</option>
                <option value="INFO">INFO</option>
                <option value="WARN">WARN</option>
                <option value="ERROR">ERROR</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onPingDiagnostic} className="px-2.5 py-1 rounded bg-cyan-500/15 text-cyan-300 text-xs font-bold cursor-pointer">
                Diagnostic Ping
              </button>
              <button type="button" onClick={onRefreshLogs} className="px-2.5 py-1 rounded bg-white/10 text-white text-xs font-bold cursor-pointer">
                Refresh
              </button>
              <button type="button" onClick={onClearLogs} className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 text-xs font-bold cursor-pointer">
                Clear
              </button>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black/80 border border-white/[0.08] font-mono text-[11px] h-[420px] overflow-y-auto space-y-1">
            {telemetryLogs
              .filter((l) => logLevelFilter === "ALL" || l.level === logLevelFilter)
              .map((l, idx) => (
                <div key={idx} className="flex gap-2">
                  <span className="text-zinc-500 shrink-0">{new Date(l.timestamp).toLocaleTimeString()}</span>
                  <span
                    className={`font-bold shrink-0 ${
                      l.level === "ERROR" ? "text-rose-400" : l.level === "WARN" ? "text-amber-400" : "text-cyan-400"
                    }`}
                  >
                    [{l.level}]
                  </span>
                  <span className="text-zinc-300">{l.message}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SUBTAB 4: ENGINE SETTINGS & 24/7 CLOUD PUBLISHING READINESS */}
      {subTab === "SETTINGS" && (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-[#11131A] border border-cyan-500/25 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div>
                <h2 className="text-sm font-bold text-white font-sora flex items-center gap-2">
                  <span className="material-symbols-outlined text-cyan-400 text-[18px]">cloud_done</span>
                  24/7 Cloud Runtime &amp; YouTube OAuth Readiness
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Run Web + PostgreSQL + 24/7 Daemon on Oracle Cloud / Docker (`./deploy.sh` or `npm run daemon`) with OAuth refresh.
                </p>
              </div>
              {youtubeAuth?.oauthClientConfigured ? (
                <a
                  href="/api/auth/youtube"
                  className="px-3.5 py-2 rounded-xl bg-red-600/85 hover:bg-red-500 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">link</span>
                  {youtubeAuth.oauthConfigured ? "Reconnect YouTube OAuth" : "Connect YouTube Channel (OAuth 2.0)"}
                </a>
              ) : (
                <span className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 font-mono text-[10px] shrink-0">
                  Set YOUTUBE_CLIENT_ID &amp; SECRET to enable 1-click OAuth
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                <span className="text-[9px] text-zinc-400 uppercase block">PostgreSQL Queue</span>
                <span className={`font-bold mt-0.5 block ${dbStatus === "CONNECTED" ? "text-emerald-400" : "text-amber-400"}`}>
                  {dbStatus}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                <span className="text-[9px] text-zinc-400 uppercase block">YouTube OAuth 2.0</span>
                <span className={`font-bold mt-0.5 block ${youtubeAuth?.oauthConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                  {youtubeAuth?.oauthConfigured
                    ? `Ready (${youtubeAuth.connectedChannelName || "Refresh Active"})`
                    : "Not Connected"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                <span className="text-[9px] text-zinc-400 uppercase block">Cloud Storage (R2)</span>
                <span className={`font-bold mt-0.5 block ${youtubeAuth?.r2Configured ? "text-cyan-300" : "text-zinc-300"}`}>
                  {youtubeAuth?.r2Configured ? "R2 Enabled" : "Oracle / VPS Disk"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                <span className="text-[9px] text-zinc-400 uppercase block">Auto-Publish 24/7</span>
                <span className={`font-bold mt-0.5 block ${settings.autoPublishOnline ? "text-emerald-400" : "text-amber-400"}`}>
                  {settings.autoPublishOnline ? `ACTIVE (${settings.maxUploadsPerDay || 4}/day)` : "OFF (Safe Audit Hold)"}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-zinc-300 truncate">
                Oracle / Ubuntu 24/7 Command: <strong className="text-cyan-300">chmod +x deploy.sh &amp;&amp; ./deploy.sh</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText("chmod +x deploy.sh && ./deploy.sh");
                  toast.success("Copied cloud deploy command");
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold cursor-pointer shrink-0"
              >
                Copy Command
              </button>
            </div>
          </div>

          <form onSubmit={onSaveSettings} className="p-5 rounded-2xl bg-[#11131A] border border-white/[0.08] space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              <div>
                <label htmlFor="settings-target-niche" className="text-zinc-400 block mb-1">Target Niche</label>
                <input
                  id="settings-target-niche"
                  name="targetNiche"
                  value={settings.targetNiche || settings.niche || ""}
                  onChange={(e) => onUpdateSettings({ ...settings, targetNiche: e.target.value, niche: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/10 text-white"
                />
              </div>
              <div>
                <label htmlFor="settings-voice-model" className="text-zinc-400 block mb-1">Voice Model</label>
                <select
                  id="settings-voice-model"
                  name="voiceName"
                  value={settings.voiceName || "en-US-GuyNeural"}
                  onChange={(e) => onUpdateSettings({ ...settings, voiceName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/10 text-white"
                >
                  {availableVoices.map((v: any) => (
                    <option key={v.name || v} value={v.name || v}>
                      {v.label || v.name || v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="settings-render-engine" className="text-zinc-400 block mb-1">Render Engine</label>
                <select
                  id="settings-render-engine"
                  name="renderEngine"
                  value={settings.renderEngine || "HYBRID"}
                  onChange={(e) => onUpdateSettings({ ...settings, renderEngine: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/10 text-white"
                >
                  <option value="HYBRID">HYBRID</option>
                  <option value="KAGGLE">KAGGLE</option>
                  <option value="GITHUB_ACTIONS">GITHUB ACTIONS</option>
                </select>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-black/45 border border-white/10">
                <span>Ad-Safe Lexicon Filter</span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, adSafeFilterEnabled: !settings.adSafeFilterEnabled })}
                  className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                    settings.adSafeFilterEnabled ? "bg-emerald-500 text-black" : "bg-zinc-700 text-white"
                  }`}
                >
                  {settings.adSafeFilterEnabled ? "ACTIVE" : "OFF"}
                </button>
              </div>
            </div>

            <button type="submit" className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs cursor-pointer">
              Save Configuration
            </button>
          </form>
        </div>
      )}

      {/* QUALITY & PROVENANCE INSPECTOR MODAL */}
      {inspectJob && (() => {
        const pkg =
          typeof inspectJob.contentPackage === "string"
            ? (() => {
                try {
                  return JSON.parse(inspectJob.contentPackage);
                } catch {
                  return {};
                }
              })()
            : inspectJob.contentPackage || {};
        const diag = inspectJob.diagnostics || {};
        const qReport = inspectJob.qualityReport || {};
        const edpData = inspectJob.edp || {};
        const artifacts = inspectJob.artifacts || {
          video: inspectJob.reviewArtifacts?.videoUrl || inspectJob.videoUrl,
          contactSheet: inspectJob.reviewArtifacts?.contactSheetUrl,
          subtitles: inspectJob.reviewArtifacts?.subtitlesUrl,
        };
        const gatesList = qReport.gates || qReport.checks || [];

        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setInspectJob(null)}
          >
            <div
              className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#11131A] border border-cyan-500/40 overflow-hidden flex flex-col font-mono text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-white/[0.08] flex items-center justify-between bg-[#151824]">
                <div>
                  <h3 className="font-bold text-white font-sora text-sm">
                    Render &amp; Quality Inspector — Job {inspectJob.id.slice(-8)} ({inspectJob.status})
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate max-w-lg">{inspectJob.generatedTitle || inspectJob.topic}</p>
                </div>
                <button type="button" onClick={() => setInspectJob(null)} aria-label="Close inspector modal" className="px-2.5 py-1 rounded bg-white/10 text-white cursor-pointer">
                  ✕
                </button>
              </div>

              <div className="flex border-b border-white/[0.08] px-4 gap-1 bg-[#0D0E13] overflow-x-auto">
                {(["PREVIEW", "QUALITY", "SUBTITLES", "EDP", "PROVENANCE", "METADATA"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setInspectTab(tab)}
                    className={`py-2.5 px-3 font-bold border-b-2 cursor-pointer ${
                      inspectTab === tab ? "border-cyan-400 text-cyan-300" : "border-transparent text-zinc-400 hover:text-white"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {inspectTab === "PREVIEW" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3 rounded-xl bg-black/45 border border-white/[0.08]">
                      {artifacts.video ? (
                        <video src={artifacts.video} controls className="max-h-72 mx-auto aspect-[9/16] rounded-lg" />
                      ) : (
                        <div className="p-8 text-center text-zinc-400">No rendered MP4 available</div>
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-black/45 border border-white/[0.08]">
                      {artifacts.contactSheet ? (
                        <img
                          src={artifacts.contactSheet}
                          alt="3x3 Contact Sheet"
                          onClick={() => setFullSizeImage(artifacts.contactSheet)}
                          className="max-h-72 mx-auto object-contain rounded cursor-pointer"
                        />
                      ) : (
                        <div className="p-8 text-center text-zinc-400">No 3x3 contact sheet recorded</div>
                      )}
                    </div>
                  </div>
                )}

                {inspectTab === "QUALITY" && (
                  <div className="space-y-3">
                    {gatesList.length === 0 ? (
                      <p className="text-zinc-400">No automated gate results recorded for this job yet.</p>
                    ) : (
                      gatesList.map((g: any, i: number) => (
                        <div key={i} className="p-3 rounded-xl bg-black/45 border border-white/[0.08] flex justify-between">
                          <span className="font-bold text-white">{g.gateName || g.name}</span>
                          <span className={g.passed ? "text-emerald-400" : "text-rose-400"}>
                            {g.passed ? "PASS" : "FAIL"} ({g.score ?? (g.passed ? 100 : 0)}/100)
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {inspectTab === "SUBTITLES" && (
                  <div className="p-4 rounded-xl bg-black/45 border border-white/[0.08] space-y-2">
                    <p>Method: {diag.captionAlignment?.method || "Linear"}</p>
                    <p>Acoustic Alignment: {String(Boolean(diag.captionAlignment?.isAcoustic))}</p>
                    {artifacts.subtitles && (
                      <a href={artifacts.subtitles} target="_blank" rel="noreferrer" className="text-cyan-400 underline">
                        Open .ass subtitle file ↗
                      </a>
                    )}
                  </div>
                )}

                {inspectTab === "EDP" && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setRawJsonView((v) => !v)}
                      className="px-3 py-1 rounded bg-white/10 text-white cursor-pointer"
                    >
                      {rawJsonView ? "Summary" : "Raw JSON"}
                    </button>
                    {rawJsonView ? (
                      <pre className="p-3 rounded bg-black/60 overflow-x-auto max-h-64">
                        {JSON.stringify(edpData?.timeline ? edpData : pkg, null, 2)}
                      </pre>
                    ) : (
                      (edpData?.timeline || pkg.segments || []).map((s: any, idx: number) => (
                        <div key={idx} className="p-2.5 rounded bg-black/45 border border-white/[0.06]">
                          Shot #{s.order || idx + 1}: {s.narration || s.text || ""}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {inspectTab === "PROVENANCE" && (
                  <div className="space-y-3">
                    <p className="text-amber-300 font-bold">Claims ({pkg.claims?.length || 0})</p>
                    {(pkg.claims || []).map((c: any, i: number) => (
                      <div key={i} className="p-2.5 rounded bg-black/45 border border-white/[0.06]">
                        {c.claimText} — <span className="text-zinc-400">{c.sourceRef}</span>
                      </div>
                    ))}
                  </div>
                )}

                {inspectTab === "METADATA" && (
                  <div className="space-y-2">
                    <p>Resolution: {diag.render?.resolution || "1080x1920"}</p>
                    <p>TTS Engine: {diag.tts?.engineUsed || inspectJob.renderEngine || "Kokoro"}</p>
                    {inspectJob.status === "FAILED" && (
                      <p className="p-3 rounded bg-rose-950/30 border border-rose-500/40 text-rose-300">
                        {sanitizeError(inspectJob.statusMessage)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {fullSizeImage && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setFullSizeImage(null)}>
          <img src={fullSizeImage} alt="Full View" className="max-h-[90vh] max-w-[90vw] object-contain" />
        </div>
      )}

      {watchVideoUrl && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setWatchVideoUrl(null)}>
          <video src={watchVideoUrl} controls autoPlay className="max-h-[85vh] aspect-[9/16] rounded-xl" />
        </div>
      )}
    </div>
  );
}
