export type PageKey =
  | 'dashboard'
  | 'agents'
  | 'planner'
  | 'studio'
  | 'editor'
  | 'publish'
  | 'analytics'
  | 'settings';

export type AgentRole =
  | 'manager'
  | 'research'
  | 'script_writer'
  | 'video_director'
  | 'video_editor'
  | 'thumbnail_designer'
  | 'seo'
  | 'analytics'
  | 'quality_checker';

export interface ProviderMeta {
  id: 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'custom';
  name: string;
  defaultBaseUrl: string;
  models: string[];
}

export interface MaskedCredential {
  id: string;
  provider: ProviderMeta['id'];
  label: string;
  baseUrl?: string;
  defaultModel: string;
  keyHint: string;
  isActive: boolean;
  createdAt: string;
}

export interface AgentConfig {
  agentRole: AgentRole;
  credentialId: string | null;
  modelOverride: string | null;
  systemInstructions: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface AgentRunStep {
  agentRole: AgentRole;
  sequenceOrder: number;
  providerUsed: string;
  modelUsed: string;
  status: 'pending' | 'running' | 'completed' | 'skipped' | 'failed';
  outputPayload?: Record<string, unknown>;
  errorMessage?: string;
  durationMs?: number;
}

export interface AgentRun {
  id: string;
  workflowType: 'full_video_pipeline' | 'content_plan' | 'analytics_review' | 'seo_pack' | 'custom';
  objective: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  steps: AgentRunStep[];
  finalSummary?: {
    mode?: string;
    totalSteps?: number;
    completedSteps?: number;
    failedSteps?: number;
    note?: string;
  };
  createdAt: string;
  completedAt?: string;
}

export interface ChannelProfile {
  niche: string;
  targetAudience: string;
  toneAndStyle: string;
  preferredFormats: ('long_form' | 'shorts')[];
  postingCadence: string;
  goals: string;
  updatedAt: string;
}

export interface ContentIdea {
  id: string;
  seriesId?: string | null;
  title: string;
  angle: string;
  hookIdea: string;
  format: 'long_form' | 'shorts';
  source: 'user' | 'ai_generated';
  status: 'backlog' | 'planned' | 'in_production' | 'published' | 'archived';
  priority: number;
  createdAt: string;
}

export interface ContentSeries {
  id: string;
  title: string;
  theme: string;
  targetEpisodes: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  createdAt: string;
}

export interface CalendarItem {
  id: string;
  ideaId?: string | null;
  title: string;
  scheduledDate: string;
  publishTime?: string;
  format: 'long_form' | 'shorts';
  status: 'scheduled' | 'drafted' | 'ready' | 'published';
  notes?: string;
}

export interface StoryboardScene {
  sceneNumber: number;
  durationSec: number;
  narration: string;
  visualPrompt: string;
  cameraDirection: string;
  bRollCue: string;
  sfxCue: string;
  transition: string;
}

export interface VideoProject {
  id: string;
  title: string;
  description: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  resolution: string;
  targetDurationSec: number;
  status: string;
  script?: {
    version: number;
    hook: string;
    body: string;
    cta: string;
    voiceoverNotes: string;
    createdAt: string;
  };
  storyboard: StoryboardScene[];
  audioSettings: {
    voiceoverEnabled: boolean;
    voiceStyle: string;
    musicTrack: string;
    musicVolumeDb: number;
    sfxEnabled: boolean;
    subtitlesEnabled: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface TimelineClip {
  id: string;
  label: string;
  startSec: number;
  durationSec: number;
  trimStartSec: number;
  color: string;
  volume?: number;
  filter?: string;
  transition?: string;
  textContent?: string;
  keyframes?: Array<{ timeSec: number; property: 'scale' | 'opacity' | 'x' | 'y'; value: number }>;
}

export interface TimelineTrack {
  id: string;
  type: 'video' | 'voiceover' | 'music' | 'text' | 'sfx';
  name: string;
  muted: boolean;
  locked: boolean;
  clips: TimelineClip[];
}

export interface EditorTimeline {
  projectId: string;
  fps: number;
  durationSec: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  tracks: TimelineTrack[];
  updatedAt: string;
}

export interface RenderJob {
  id: string;
  projectId: string;
  status: string;
  preset: string;
  aspectRatio: string;
  progress: number;
  ffmpegCommand: string;
  errorMessage?: string;
  createdAt: string;
}

export interface YouTubeUpload {
  id: string;
  projectId?: string | null;
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  privacyStatus: 'private' | 'unlisted' | 'public';
  scheduledPublishAt?: string | null;
  approvalStatus: 'pending_review' | 'approved' | 'rejected';
  approvedByUserAt?: string | null;
  approvedPayloadHash?: string | null;
  uploadStatus: string;
  youtubeVideoId?: string | null;
  createdAt: string;
}

export interface LearningEntry {
  id: string;
  category: string;
  observation: string;
  hypothesis: string;
  recommendedExperiment: string;
  confidence: string;
  causationDisclaimer: string;
  createdAt: string;
}

export interface HealthResponse {
  status: string;
  diagnostics: {
    database: { connected: boolean; message: string };
    ffmpeg: { available: boolean; version?: string; binary: string; message: string };
    googleOAuthConfigured: boolean;
    encryptionKeyEphemeral: boolean;
    nodeVersion: string;
  };
}
