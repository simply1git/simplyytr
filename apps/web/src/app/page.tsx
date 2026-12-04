"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FramingMode,
  InspectorTab,
  PodcastApiData,
  PodcastClip,
  StreamTab,
  TranscriptCue,
  WorkspaceMode,
} from "../components/studio/types";
import { SUBTITLE_PRESETS } from "../components/studio/constants";
import { TopCommandBar } from "../components/studio/TopCommandBar";
import { FleetNavigator } from "../components/studio/FleetNavigator";
import { HeroStagePlayer } from "../components/studio/HeroStagePlayer";
import { InspectorDeck } from "../components/studio/InspectorDeck";
import { BrandKitModal } from "../components/studio/BrandKitModal";
import { CommandPaletteModal } from "../components/studio/CommandPaletteModal";
import { CreatorsIngestView } from "../components/studio/CreatorsIngestView";
import { DistributionMatrixView } from "../components/studio/DistributionMatrixView";
import { SystemComplianceLab } from "../components/studio/SystemComplianceLab";

export default function SimplyYtrEmpireStudio() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("STUDIO");
  const [streamTab, setStreamTab] = useState<StreamTab>("SHORTS");
  const [framingMode, setFramingMode] = useState<FramingMode>("AMBIENT_9_16");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("STYLE");

  // Core Podcast / Multi-Creator Studio State
  const [podcastData, setPodcastData] = useState<PodcastApiData | null>(null);
  const [selectedClip, setSelectedClip] = useState<PodcastClip | null>(null);
  const [activePreset, setActivePreset] = useState<string>("SHAMANI_STUDIO_PRO");
  const [editedCues, setEditedCues] = useState<TranscriptCue[]>([]);

  // Player & Timing State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);

  // Action Loading States
  const [isRerendering, setIsRerendering] = useState(false);
  const [isRenderingLong, setIsRenderingLong] = useState(false);
  const [isSplicingBroll, setIsSplicingBroll] = useState(false);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Modals & Command Palette
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [brandModalMode, setBrandModalMode] = useState<"EDIT" | "ADD">("EDIT");
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);

  // System & Compliance Lab State (Preserved Audited Pipeline Controls)
  const [jobs, setJobs] = useState<any[]>([]);
  const [statusCounts, setStatusCounts] = useState<any>({});
  const [dbStatus, setDbStatus] = useState<"CONNECTED" | "OFFLINE" | "CHECKING">("CHECKING");
  const [telemetryLogs, setTelemetryLogs] = useState<any[]>([]);
  const [workerTelemetry, setWorkerTelemetry] = useState<any>(null);
  const [loadingSystem, setLoadingSystem] = useState(false);
  const [settings, setSettings] = useState<any>({
    targetNiche: "Motivation",
    niche: "Motivation",
    voiceName: "en-US-GuyNeural",
    renderEngine: "HYBRID",
    adSafeFilterEnabled: true,
    availableVoices: [
      { name: "en-US-GuyNeural", label: "Guy (US Male)" },
      { name: "en-US-JennyNeural", label: "Jenny (US Female)" },
      { name: "en-IN-PrabhatNeural", label: "Prabhat (Indian Male)" },
      { name: "en-IN-NeerjaNeural", label: "Neerja (Indian Female)" },
    ],
  });

  const fetchPodcastData = useCallback(async () => {
    try {
      const res = await fetch("/api/pipeline/podcast");
      const json = await res.json();
      if (json.status === "success" && json.data) {
        const data: PodcastApiData = json.data;
        setPodcastData(data);

        const chanPreset = data.activeChannel?.style_preset;
        if (chanPreset && SUBTITLE_PRESETS.some((p) => p.id === chanPreset)) {
          setActivePreset((prev) => prev || chanPreset);
        }

        setSelectedClip((prev) => {
          const all = [...(data.viralShorts || []), ...(data.longClips || [])];
          if (prev) {
            const match = all.find((c) => c.id === prev.id);
            if (match) return { ...prev, ...match };
          }
          const initial = data.viralShorts?.[0] || data.longClips?.[0] || null;
          if (initial) {
            setEditedCues(initial.transcript_cues || []);
          }
          return initial;
        });
      }
    } catch (err) {
      console.error("Failed to fetch studio state:", err);
    }
  }, []);

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/pipeline/jobs?limit=50");
      const data = await res.json();
      if (data.jobs) setJobs(data.jobs);
      if (data.statusCounts) setStatusCounts(data.statusCounts);
      setDbStatus(data.warning ? "OFFLINE" : "CONNECTED");
    } catch {
      setDbStatus("OFFLINE");
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/pipeline/logs?limit=150");
      const data = await res.json();
      if (data.logs) setTelemetryLogs(data.logs);
      if (data.workerStatus) setWorkerTelemetry(data.workerStatus);
    } catch {}
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.settings) setSettings((prev: any) => ({ ...prev, ...data.settings }));
    } catch {}
  }, []);

  useEffect(() => {
    fetchPodcastData();
    fetchJobs();
    fetchLogs();
    fetchSettings();
    const timer = setInterval(() => {
      fetchPodcastData();
      fetchJobs();
      fetchLogs();
    }, 5000);
    return () => clearInterval(timer);
  }, [fetchPodcastData, fetchJobs, fetchLogs, fetchSettings]);

  // Surface confirmation toast when redirected back from YouTube OAuth callback
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("youtube_connected") === "1") {
      const ch = params.get("channel") || "YouTube Channel";
      toast.success(`Connected YouTube OAuth: ${ch}`);
      params.delete("youtube_connected");
      params.delete("channel");
      const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      window.history.replaceState({}, "", clean);
    }
  }, []);

  // Global Cmd/Ctrl+K Palette Shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Sync clip edits, framing mode & transcript cues whenever selection changes
  useEffect(() => {
    if (!selectedClip) return;
    setEditedCues(selectedClip.transcript_cues || []);
    setVideoCurrentTime(0);
    const isLong = Boolean(selectedClip.format?.includes("16:9") || selectedClip.id?.startsWith("clip_"));
    if (isLong) {
      setStreamTab("LONG_CLIPS");
      setFramingMode("CINEMA_16_9");
    } else {
      setStreamTab("SHORTS");
      setFramingMode((prev) => (prev === "CINEMA_16_9" ? "AMBIENT_9_16" : prev));
    }
  }, [selectedClip?.id]);

  // Fast ingestion polling when active
  const prevIngestingRef = useRef(false);
  useEffect(() => {
    let poll: any;
    const isActive = Boolean(podcastData?.ingestionStatus?.active);
    if (isActive) {
      poll = setInterval(fetchPodcastData, 2500);
    } else if (prevIngestingRef.current && podcastData?.ingestionStatus?.stage === "COMPLETED") {
      toast.success(`Ingestion complete: "${podcastData.ingestionStatus.title || "Episode"}"`);
      if (podcastData.ingestionStatus.episode_id) {
        handleSwitchEpisode(podcastData.ingestionStatus.episode_id);
      }
    }
    prevIngestingRef.current = isActive;
    return () => {
      if (poll) clearInterval(poll);
    };
  }, [podcastData?.ingestionStatus?.active]);

  const handleSeekToTime = useCallback((sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, sec);
      videoRef.current.play().catch(() => {});
    }
    setVideoCurrentTime(Math.max(0, sec));
  }, []);

  const handleStreamTabChange = (tab: StreamTab) => {
    setStreamTab(tab);
    const pool = tab === "SHORTS" ? podcastData?.viralShorts : podcastData?.longClips;
    if (pool && pool.length > 0) {
      setSelectedClip(pool[0]);
    }
  };

  const handleSelectCreator = async (channelId: string) => {
    const tId = toast.loading("Switching creator network...");
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_channel", channelId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Creator switched!", { id: tId });
        const chanPreset = data.activeChannel?.style_preset;
        if (chanPreset && SUBTITLE_PRESETS.some((p) => p.id === chanPreset)) {
          setActivePreset(chanPreset);
        }
        if (data.switchedEpisodeId) {
          setSelectedClip(null);
        }
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Failed to switch creator", { id: tId });
      }
    } catch {
      toast.error("Network error switching creator", { id: tId });
    }
  };

  const handleSaveBranding = async (payload: any): Promise<boolean> => {
    const tId = toast.loading("Saving Dual-Channel Brand Kit...");
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_channel_branding", ...payload }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success("Dual-Channel Brand Kit saved!", { id: tId });
        await fetchPodcastData();
        return true;
      }
      toast.error(data.message || "Save failed", { id: tId });
      return false;
    } catch {
      toast.error("Network error saving brand kit", { id: tId });
      return false;
    }
  };

  const handleAddCreator = async (payload: any): Promise<boolean> => {
    const tId = toast.loading(`Provisioning Creator & collecting data from ${payload.handle}...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_channel", ...payload }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Creator added!", { id: tId });
        await fetchPodcastData();
        return true;
      }
      toast.error(data.message || "Failed to add creator", { id: tId });
      return false;
    } catch {
      toast.error("Network error adding creator", { id: tId });
      return false;
    }
  };

  const handleDeleteCreator = async (channelId: string) => {
    const tId = toast.loading("Removing creator profile...");
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_channel", channelId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Creator removed", { id: tId });
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Delete failed", { id: tId });
      }
    } catch {
      toast.error("Network error removing creator", { id: tId });
    }
  };

  const handleAddSourceChannel = async (payload: {
    channelId: string;
    handleOrUrl: string;
    channelType: "MAIN" | "CLIPS" | "SHORTS" | "PLAYLIST";
    label?: string;
  }): Promise<boolean> => {
    const tId = toast.loading(`Connecting & collecting videos from ${payload.handleOrUrl}...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_source_channel", ...payload }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Source channel added!", { id: tId });
        await fetchPodcastData();
        return true;
      }
      toast.error(data.message || "Failed to add source channel", { id: tId });
      return false;
    } catch {
      toast.error("Network error adding source channel", { id: tId });
      return false;
    }
  };

  const handleRemoveSourceChannel = async (channelId: string, sourceId: string) => {
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_source_channel", channelId, sourceId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success("Source channel removed");
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Remove failed");
      }
    } catch {
      toast.error("Network error removing source");
    }
  };

  const handleCollectChannelData = async (channelId: string, sourceId?: string) => {
    const tId = toast.loading("Collecting latest videos from source channels...");
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "collect_channel_data", channelId, sourceId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Collected latest videos!", { id: tId });
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Collection failed", { id: tId });
      }
    } catch {
      toast.error("Network error collecting channel data", { id: tId });
    }
  };

  const handleSwitchEpisode = async (episodeId: string) => {
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch_episode", episodeId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        const syncedPreset = data.activeChannel?.style_preset;
        if (syncedPreset && SUBTITLE_PRESETS.some((p) => p.id === syncedPreset)) {
          setActivePreset(syncedPreset);
        }
        setSelectedClip(null);
        await fetchPodcastData();
        toast.success(
          data.activeChannel?.name
            ? `Switched episode • Synced ${data.activeChannel.name}`
            : "Switched active episode"
        );
      } else {
        toast.error(data.message || "Switch episode failed");
      }
    } catch {
      toast.error("Network error switching episode");
    }
  };

  const handleRerenderClip = async (presetOverride?: string) => {
    if (!selectedClip?.id || isRerendering) return;
    const presetToUse = presetOverride || activePreset;
    setIsRerendering(true);
    const tId = toast.loading(`Burning ${selectedClip.id} with ${presetToUse}...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rerender_clip",
          clipId: selectedClip.id,
          episodeId: podcastData?.activeEpisodeId,
          preset: presetToUse,
          framingMode: framingMode === "SPLIT_9_16" ? "SPLIT_50_50" : "AMBIENT_9_16",
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(`Rendered with ${presetToUse}!`, { id: tId });
        await fetchPodcastData();
        videoRef.current?.load();
      } else {
        toast.error(data.message || "Render failed", { id: tId });
      }
    } catch {
      toast.error("Network error triggering render", { id: tId });
    } finally {
      setIsRerendering(false);
    }
  };

  const handleRenderLongClip = async (clipIdOverride?: string) => {
    const targetId = clipIdOverride || selectedClip?.id;
    if (!targetId || isRenderingLong) return;
    setIsRenderingLong(true);
    const tId = toast.loading(`Rendering 16:9 Broadcast Masterclass (${targetId})...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "render_long_clip",
          clipId: targetId,
          episodeId: podcastData?.activeEpisodeId,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Masterclass rendered!", { id: tId });
        await fetchPodcastData();
        videoRef.current?.load();
      } else {
        toast.error(data.message || "Masterclass render failed", { id: tId });
      }
    } catch {
      toast.error("Network error rendering masterclass", { id: tId });
    } finally {
      setIsRenderingLong(false);
    }
  };

  const handleSpliceBroll = async () => {
    if (!selectedClip?.id || isSplicingBroll) return;
    setIsSplicingBroll(true);
    const tId = toast.loading(`Splicing contextual B-Roll into ${selectedClip.id}...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "splice_broll",
          clipId: selectedClip.id,
          episodeId: podcastData?.activeEpisodeId,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success("B-Roll spliced successfully!", { id: tId });
        await fetchPodcastData();
        videoRef.current?.load();
      } else {
        toast.error(data.message || "B-Roll splice failed", { id: tId });
      }
    } catch {
      toast.error("Network error splicing B-Roll", { id: tId });
    } finally {
      setIsSplicingBroll(false);
    }
  };

  const handleSaveTranscript = async () => {
    if (!selectedClip?.id) return;
    setSavingTranscript(true);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_transcript",
          clipId: selectedClip.id,
          episodeId: podcastData?.activeEpisodeId,
          type: selectedClip.format?.includes("16:9") ? "long" : "short",
          cues: editedCues,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success("Transcript & SRT synchronized!");
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Failed to save transcript");
      }
    } catch {
      toast.error("Network error saving transcript");
    } finally {
      setSavingTranscript(false);
    }
  };

  const handleUpdateWord = (cueIdx: number, wordIdx: number, newWord: string) => {
    setEditedCues((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      if (next[cueIdx]?.words?.[wordIdx]) {
        next[cueIdx].words[wordIdx].word = newWord;
        next[cueIdx].text = next[cueIdx].words.map((w: any) => w.word).join(" ");
      }
      return next;
    });
  };

  const handleLaunchCapcut = async () => {
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open_capcut" }),
      });
      const data = await res.json();
      if (data.status === "success") toast.success("CapCut Desktop launched!");
      else toast.error(data.message || "CapCut launch failed");
    } catch {
      toast.error("Failed to open CapCut Desktop");
    }
  };

  const handleIngestUrlOrPath = async (payload: { source: string; title?: string; guest?: string; whisperModel?: string; language?: string }) => {
    setIngesting(true);
    const tId = toast.loading("Starting Dual-Stream Episode Ingestion...");
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ingest_episode",
          videoUrl: payload.source,
          customTitle: payload.title,
          guestName: payload.guest,
          channelId: podcastData?.activeChannel?.id,
          whisperModel: payload.whisperModel,
          language: payload.language,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Ingestion started!", { id: tId });
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Ingestion failed", { id: tId });
      }
    } catch {
      toast.error("Network error triggering ingestion", { id: tId });
    } finally {
      setIngesting(false);
    }
  };

  const handleAutoCreateVideo = async (video: any, opts?: { whisperModel?: string; language?: string }) => {
    const tId = toast.loading(`Auto-curating "${video.title}"...`);
    try {
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto_fetch_create",
          videoUrl: video.local_path || video.url,
          customTitle: video.title,
          channelId: podcastData?.activeChannel?.id,
          whisperModel: opts?.whisperModel,
          language: opts?.language,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Auto-curation pipeline started!", { id: tId });
        await fetchPodcastData();
      } else {
        toast.error(data.message || "Auto-curation failed", { id: tId });
      }
    } catch {
      toast.error("Network error running auto-curation", { id: tId });
    }
  };

  const handleCopyText = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    toast.success("Copied to clipboard!");
    setTimeout(() => setCopiedField(null), 2200);
  };

  // Legacy System & Compliance Controls
  const handleControlAction = async (action: "start" | "stop" | "clear", mode = "all") => {
    setLoadingSystem(true);
    try {
      const res = await fetch("/api/pipeline/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, mode }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Executed");
        fetchJobs();
      } else {
        toast.error(data.error || "Control failed");
      }
    } finally {
      setLoadingSystem(false);
    }
  };

  const handleTriggerJob = async (qualityProfile: "STANDARD" | "CINEMATIC_PRO") => {
    setLoadingSystem(true);
    try {
      const res = await fetch("/api/pipeline/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: 1, force: true, qualityProfile }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Job triggered");
        fetchJobs();
      } else {
        toast.error(data.error || "Trigger failed");
      }
    } finally {
      setLoadingSystem(false);
    }
  };

  const handleRunLocalRender = async (jobId: string, qualityProfile: "STANDARD" | "CINEMATIC_PRO") => {
    setLoadingSystem(true);
    const tId = toast.loading(`Rendering Job ${jobId.slice(-8)} (${qualityProfile})...`);
    try {
      const res = await fetch("/api/pipeline/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "render", jobId, qualityProfile }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Render complete", { id: tId });
        fetchJobs();
      } else {
        toast.error(data.error || "Render failed", { id: tId });
      }
    } finally {
      setLoadingSystem(false);
    }
  };

  const handlePublishJob = async (jobId: string) => {
    const tId = toast.loading("Publishing to YouTube...");
    try {
      const res = await fetch("/api/pipeline/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success("Published!", { id: tId });
        fetchJobs();
      } else {
        toast.error(data.error || "Publish failed", { id: tId });
      }
    } catch {
      toast.error("Network error publishing", { id: tId });
    }
  };

  const handleQueueForAudit = async () => {
    if (!selectedClip) return;
    const tId = toast.loading(`Queuing "${selectedClip.id}" for audit...`);
    try {
      const isLong = Boolean(selectedClip.format?.includes("16:9") || selectedClip.id?.startsWith("clip_"));
      const res = await fetch("/api/pipeline/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue_for_audit",
          clipId: selectedClip.id,
          episodeId: podcastData?.activeEpisodeId,
          topic: selectedClip.title || selectedClip.banner || "Podcast Clip",
          generatedTitle: selectedClip.titles?.title_a || selectedClip.title,
          generatedDescription: selectedClip.description || "",
          generatedTags: selectedClip.tags || [],
          pinnedCommentText: selectedClip.pinned_comment || "",
          videoStyle: isLong ? "MASTERCLASS_16_9" : "SHORT_9_16",
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        toast.success(data.message || "Clip queued for audit!", { id: tId });
        fetchJobs();
      } else {
        toast.error(data.message || "Queue failed", { id: tId });
      }
    } catch {
      toast.error("Network error queuing clip", { id: tId });
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) toast.success("Engine settings saved");
      else toast.error("Failed to save settings");
    } catch {
      toast.error("Error saving settings");
    }
  };

  const creators = podcastData?.channelProfiles?.channels || [];
  const activeCreator = podcastData?.activeChannel || null;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#09090B] text-zinc-100 lg:overflow-hidden select-none sm:select-auto">
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#13151D",
            color: "#F4F4F5",
            border: "1px solid rgba(255,255,255,0.12)",
            fontSize: "12px",
          },
        }}
      />

      <TopCommandBar
        mode={workspaceMode}
        onModeChange={setWorkspaceMode}
        creators={creators}
        activeCreator={activeCreator}
        onSelectCreator={handleSelectCreator}
        onOpenBrandingEditor={() => {
          setBrandModalMode("EDIT");
          setBrandModalOpen(true);
        }}
        onOpenAddCreator={() => {
          setBrandModalMode("ADD");
          setBrandModalOpen(true);
        }}
        onOpenCommandPalette={() => setCmdPaletteOpen(true)}
        ingestionStatus={podcastData?.ingestionStatus}
        dbStatus={dbStatus}
        youtubeAuth={podcastData?.youtubeAuth}
        capcutInstalled={Boolean(podcastData?.capcutInstalled)}
        onLaunchCapcut={handleLaunchCapcut}
      />

      {/* MODE 1: RESPONSIVE 3-ZONE STUDIO NLE WORKSPACE */}
      {workspaceMode === "STUDIO" && (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
          <FleetNavigator
            streamTab={streamTab}
            onStreamTabChange={handleStreamTabChange}
            activeCreator={activeCreator}
            episodes={podcastData?.episodes || []}
            activeEpisodeId={podcastData?.activeEpisodeId || ""}
            onSwitchEpisode={handleSwitchEpisode}
            shorts={podcastData?.viralShorts || []}
            longClips={podcastData?.longClips || []}
            selectedClip={selectedClip}
            onSelectClip={(clip) => setSelectedClip(clip)}
            onOpenIngest={() => setWorkspaceMode("CREATORS")}
          />

          <HeroStagePlayer
            videoRef={videoRef}
            clip={selectedClip}
            activeCreator={activeCreator}
            framingMode={framingMode}
            onFramingModeChange={setFramingMode}
            activePreset={activePreset}
            currentTime={videoCurrentTime}
            onTimeUpdate={setVideoCurrentTime}
            onSeekToTime={handleSeekToTime}
            onRerenderClip={() => handleRerenderClip()}
            onRenderLongClip={() => handleRenderLongClip()}
            onSpliceBroll={handleSpliceBroll}
            onLaunchCapcut={handleLaunchCapcut}
            isRerendering={isRerendering}
            isRenderingLong={isRenderingLong}
            isSplicingBroll={isSplicingBroll}
          />

          <InspectorDeck
            tab={inspectorTab}
            onTabChange={setInspectorTab}
            clip={selectedClip}
            activeCreator={activeCreator}
            activePreset={activePreset}
            onSelectPreset={setActivePreset}
            onRerenderClip={handleRerenderClip}
            currentTime={videoCurrentTime}
            onSeekToTime={handleSeekToTime}
            editedCues={editedCues}
            onUpdateWord={handleUpdateWord}
            onSaveTranscript={handleSaveTranscript}
            savingTranscript={savingTranscript}
            onCopyText={handleCopyText}
            copiedField={copiedField}
            onOpenBrandingEditor={() => {
              setBrandModalMode("EDIT");
              setBrandModalOpen(true);
            }}
            onLaunchCapcut={handleLaunchCapcut}
            capcutDraftsCount={podcastData?.capcutRegisteredDrafts || 0}
            learnedStyle={podcastData?.learnedStyle}
            engineTelemetry={podcastData?.engineTelemetry}
            youtubeAuth={podcastData?.youtubeAuth}
            onQueueForAudit={selectedClip ? handleQueueForAudit : undefined}
          />
        </main>
      )}

      {/* MODE 2: MULTI-CREATOR NETWORKS & EPISODE INGESTION HUB */}
      {workspaceMode === "CREATORS" && (
        <CreatorsIngestView
          creators={creators}
          activeCreator={activeCreator}
          onSelectCreator={handleSelectCreator}
          onDeleteCreator={handleDeleteCreator}
          onOpenAddCreator={() => {
            setBrandModalMode("ADD");
            setBrandModalOpen(true);
          }}
          onOpenBrandingEditor={() => {
            setBrandModalMode("EDIT");
            setBrandModalOpen(true);
          }}
          onAddSourceChannel={handleAddSourceChannel}
          onRemoveSourceChannel={handleRemoveSourceChannel}
          onCollectChannelData={handleCollectChannelData}
          episodes={podcastData?.episodes || []}
          activeEpisodeId={podcastData?.activeEpisodeId || ""}
          onSwitchEpisode={handleSwitchEpisode}
          discoveredVideos={podcastData?.discoveredVideos || []}
          ingestionStatus={podcastData?.ingestionStatus}
          ingesting={ingesting}
          onIngestUrlOrPath={handleIngestUrlOrPath}
          onAutoCreateVideo={handleAutoCreateVideo}
        />
      )}

      {/* MODE 3: CROSS-CHANNEL DISTRIBUTION MATRIX */}
      {workspaceMode === "MATRIX" && (
        <DistributionMatrixView
          activeCreator={activeCreator}
          podcastTitle={podcastData?.podcastTitle || "Episode"}
          guest={podcastData?.guest || "Featured Guest"}
          duration={podcastData?.duration || "0m"}
          totalWords={podcastData?.totalWords || 0}
          capcutDraftsCount={podcastData?.capcutRegisteredDrafts || 0}
          episodes={podcastData?.episodes || []}
          activeEpisodeId={podcastData?.activeEpisodeId || ""}
          onSwitchEpisode={handleSwitchEpisode}
          shorts={podcastData?.viralShorts || []}
          longClips={podcastData?.longClips || []}
          onOpenClipInStudio={(clip) => {
            setSelectedClip(clip);
            setWorkspaceMode("STUDIO");
          }}
          onRenderLongClip={handleRenderLongClip}
          learnedStyle={podcastData?.learnedStyle}
          engineTelemetry={podcastData?.engineTelemetry}
          youtubeAuth={podcastData?.youtubeAuth}
        />
      )}

      {/* MODE 4: SYSTEM, QUALITY INSPECTOR & COMPLIANCE LAB */}
      {workspaceMode === "SYSTEM" && (
        <SystemComplianceLab
          jobs={jobs}
          statusCounts={statusCounts}
          dbStatus={dbStatus}
          settings={settings}
          youtubeAuth={podcastData?.youtubeAuth}
          onUpdateSettings={setSettings}
          onSaveSettings={handleSaveSettings}
          telemetryLogs={telemetryLogs}
          workerTelemetry={workerTelemetry}
          onRefreshJobs={fetchJobs}
          onControlAction={handleControlAction}
          onTriggerJob={handleTriggerJob}
          onRunLocalRender={handleRunLocalRender}
          onPublishJob={handlePublishJob}
          onRefreshLogs={fetchLogs}
          onClearLogs={async () => {
            await fetch("/api/pipeline/logs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "clear" }),
            });
            fetchLogs();
            toast.success("Logs cleared");
          }}
          onPingDiagnostic={async () => {
            await fetch("/api/pipeline/logs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "test",
                message: `Diagnostic Health Ping OK • ${new Date().toLocaleTimeString()}`,
                level: "INFO",
              }),
            });
            fetchLogs();
            toast.success("Diagnostic ping logged");
          }}
          loading={loadingSystem}
        />
      )}

      {/* CREATOR BRAND KIT / ADD CREATOR MODAL */}
      <BrandKitModal
        open={brandModalOpen}
        mode={brandModalMode}
        creator={activeCreator}
        onClose={() => setBrandModalOpen(false)}
        onSaveBranding={handleSaveBranding}
        onAddCreator={handleAddCreator}
      />

      {/* KEYBOARD COMMAND PALETTE (CTRL/CMD + K) */}
      <CommandPaletteModal
        open={cmdPaletteOpen}
        onClose={() => setCmdPaletteOpen(false)}
        creators={creators}
        episodes={podcastData?.episodes || []}
        shorts={podcastData?.viralShorts || []}
        longClips={podcastData?.longClips || []}
        onSelectCreator={handleSelectCreator}
        onSelectEpisode={handleSwitchEpisode}
        onSelectClip={(clip) => setSelectedClip(clip)}
        onSelectPreset={(preset) => {
          setActivePreset(preset);
          setInspectorTab("STYLE");
        }}
        onSelectMode={setWorkspaceMode}
        onOpenBrandingEditor={() => {
          setBrandModalMode("EDIT");
          setBrandModalOpen(true);
        }}
      />
    </div>
  );
}
