export type WorkspaceMode = "STUDIO" | "CREATORS" | "MATRIX" | "SYSTEM";
export type StreamTab = "SHORTS" | "LONG_CLIPS";
export type FramingMode = "AMBIENT_9_16" | "SPLIT_9_16" | "CINEMA_16_9";
export type InspectorTab = "STYLE" | "TRANSCRIPT" | "PUBLISH" | "EXPORT";
export type SocialPlatform = "TWITTER" | "LINKEDIN" | "COMMUNITY";

export interface BrandColors {
  primaryHighlight: string;
  bannerGlow: string;
  accent: string;
}

export interface ChannelEndpoint {
  name: string;
  handle: string;
  watermark: string;
  preset?: string;
  lower_third_prefix?: string;
}

export interface SourceChannel {
  id: string;
  name: string;
  handle: string;
  url: string;
  type?: "MAIN" | "CLIPS" | "SHORTS" | "PODCAST" | "PLAYLIST";
  last_synced_at?: string;
  video_count?: number;
}

export interface DiscoveredRemoteVideo {
  id: string;
  title: string;
  url: string;
  duration: string;
  duration_sec: number;
  duration_tier?: string;
  thumbnail?: string;
  views?: string;
  view_count?: number;
  vph?: number | null;
  vph_status?: string;
  age_label?: string | null;
  published_at?: string | null;
  outlier_multiplier?: number;
  is_breakout?: boolean;
  archetype?: string;
  is_local?: boolean;
  local_path?: string;
  source_channel_handle?: string;
  source_channel_name?: string;
}

export interface NicheScoutResult {
  query: string;
  view_floor: number;
  view_ceiling: number;
  median_label: string;
  ceiling_label: string;
  breakout_count: number;
  active_vph_breakouts?: number;
  keyword_supply_gap?: string;
  recommended_duration_tier?: string;
  detected_archetypes: Array<{ archetype: string; count: number }>;
  way_in_strategy: string;
  candidates: DiscoveredRemoteVideo[];
}

export interface CreatorProfile {
  id: string;
  name: string;
  host_name?: string;
  show_title?: string;
  handle: string;
  url?: string;
  avatar_url?: string | null;
  followers?: string;
  style_preset?: string;
  style_label?: string;
  target_shorts_duration?: string;
  target_masterclass_duration?: string;
  auto_create_on_publish?: boolean;
  brand_colors?: BrandColors;
  shorts_channel?: ChannelEndpoint;
  clips_channel?: ChannelEndpoint;
  source_channels?: SourceChannel[];
  recent_videos?: DiscoveredRemoteVideo[];
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
  probability?: number;
}

export interface TranscriptCue {
  start: number;
  end: number;
  text: string;
  words?: WordTiming[];
  speaker?: string;
}

export interface VideoChapter {
  timestamp: string;
  title: string;
}

export interface ThumbnailConcept {
  headline_text?: string;
  concept_overlay_text?: string;
  sub_text?: string;
  text_color?: string;
  accent_color?: string;
  subject_expression?: string;
  expression_hook?: string;
  layout_style?: string;
}

export interface ThumbnailABVariant {
  variant: string;
  archetype: string;
  headline: string;
  visual_spec: string;
  psychology_note: string;
}

export interface TitlePsychologyItem {
  formula: string;
  trigger: string;
  awareness_level: string;
}

export interface Hook4Ps {
  promise: string;
  proof: string;
  plan: string;
  persona: string;
  time_to_value_rule: string;
}

export interface TitleTruthTree {
  title_promise: string;
  acceptance_criteria: string[];
}

export interface AlgorithmPredictionBlueprint {
  pool_indexing_keywords?: string[];
  reaction_model_807s?: {
    will_click_potential_ctr?: string;
    expected_watch_time_per_impression?: string;
    will_like_satisfaction?: string;
    recency_and_time_budget_fit?: string;
  };
  search_ranking_pillars?: {
    relevance_alignment?: string;
    channel_history_discipline?: string;
    low_supply_keyword_wedge?: string;
  };
  suggestion_next_token_strategy?: string;
  exploration_and_recalibration_note?: string;
}

export interface SocialPack {
  twitter_thread?: string[];
  linkedin_post?: string;
  community_poll?: {
    question?: string;
    poll_question?: string;
    options?: string[];
  };
  community_post?: {
    poll_question?: string;
    options?: string[];
  };
}

export interface PodcastClip {
  id: string;
  title?: string;
  title_primary?: string;
  title_conversational?: string;
  title_curiosity?: string;
  topic?: string;
  banner?: string;
  hook?: string;
  theme?: string;
  lower_third_banner?: string;
  start?: number;
  end?: number;
  start_sec?: number;
  end_sec?: number;
  duration?: number;
  duration_sec?: number;
  duration_formatted?: string;
  is_rendered?: boolean;
  has_thumbnail?: boolean;
  has_split?: boolean;
  size_mb?: number;
  format?: string;
  resolution?: string;
  fps?: number;
  audio_lufs?: string;
  codec?: string;
  video_url?: string | null;
  split_video_url?: string | null;
  download_url?: string | null;
  thumbnail_url?: string | null;
  srt_url?: string | null;
  ass_url?: string | null;
  transcript_cues?: TranscriptCue[];
  total_words?: number;
  capcut_draft_name?: string;
  vrs_score?: number;
  vrs_breakdown?: {
    score: number;
    hook: number;
    emotion: number;
    quotability: number;
    loop: number;
  };
  title_formulas?: string[];
  titles?: {
    title_a?: string;
    title_b?: string;
    title_c?: string;
    title_d?: string | null;
    title_e?: string | null;
    ctr_a?: number;
    ctr_b?: number;
    ctr_c?: number;
    ctr_d?: number;
    ctr_e?: number;
  };
  rendered_preset?: string;
  learned_layout?: string;
  dynamic_zoom_enabled?: boolean;
  broll_applied?: boolean;
  opening_quote?: string;
  timecode_label?: string;
  chapters?: VideoChapter[];
  description?: string;
  tags?: string[];
  pinned_comment?: string;
  social_pack?: SocialPack | null;
  thumbnail_concept?: ThumbnailConcept | null;
  thumbnail_direction?: ThumbnailConcept | null;
  youtube_package?: any;
}

export interface LearnedStyleProfile {
  clean_body_start_sec: number;
  learned_layout: string;
  target_short_duration_sec: number;
  target_clip_duration_sec?: number;
  edited_shorts_found?: Array<{ id?: string; title?: string; url?: string; duration?: string }>;
  edited_clips_found?: Array<{ id?: string; title?: string; url?: string; duration?: string }>;
  prioritized_chapters?: Array<{ title?: string; start_time?: number; end_time?: number }>;
}

export interface EngineTelemetry {
  whisper_model?: string;
  detected_language?: string;
  dynamic_zoom_enabled?: boolean;
  auto_broll_enabled?: boolean;
}

export interface YouTubeAuthStatus {
  oauthConfigured: boolean;
  oauthClientConfigured?: boolean;
  r2Configured?: boolean;
  autoPublishOnline: boolean;
  publishEndpoint: string;
  connectedChannelName?: string | null;
}

export interface EpisodeSummary {
  id: string;
  title: string;
  guest: string;
  host?: string;
  channel_id?: string;
  duration_formatted: string;
  status: string;
  long_clips_count: number;
  viral_shorts_count: number;
}

export interface DiscoveredLocalVideo {
  filename: string;
  path: string;
  size_mb: number;
  is_candidate: boolean;
}

export interface IngestionStatus {
  active: boolean;
  stage: string;
  progress: number;
  message: string;
  episode_id?: string;
  title?: string;
  error?: string;
  timestamp?: number;
}

export interface PodcastApiData {
  activeEpisodeId: string;
  channelProfiles: {
    active_channel_id: string;
    channels: CreatorProfile[];
  };
  activeChannel: CreatorProfile | null;
  ingestionStatus: IngestionStatus;
  episodes: EpisodeSummary[];
  discoveredVideos: DiscoveredLocalVideo[];
  podcastTitle: string;
  guest: string;
  duration: string;
  totalWords: number;
  totalCuratedClips: number;
  readyToPublishCount: number;
  capcutInstalled: boolean;
  capcutRegisteredDrafts: number;
  longClips: PodcastClip[];
  viralShorts: PodcastClip[];
  matrix?: any;
  learnedStyle?: LearnedStyleProfile | null;
  engineTelemetry?: EngineTelemetry | null;
  youtubeAuth?: YouTubeAuthStatus;
  availableSubtitlePresets?: Array<{
    id: string;
    label: string;
    description: string;
  }>;
}
