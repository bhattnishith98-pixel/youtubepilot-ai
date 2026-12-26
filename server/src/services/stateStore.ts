import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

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

export interface StoredCredential {
  id: string;
  provider: 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'custom';
  label: string;
  baseUrl?: string;
  defaultModel: string;
  encryptedApiKey: string;
  iv: string;
  authTag: string;
  keyHint: string;
  isActive: boolean;
  createdAt: string;
}

export interface AgentConfigRecord {
  agentRole: AgentRole;
  credentialId: string | null;
  modelOverride: string | null;
  systemInstructions: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface ChannelProfileRecord {
  niche: string;
  targetAudience: string;
  toneAndStyle: string;
  preferredFormats: ('long_form' | 'shorts')[];
  postingCadence: string;
  goals: string;
  updatedAt: string;
}

export interface ContentIdeaRecord {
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

export interface ContentSeriesRecord {
  id: string;
  title: string;
  theme: string;
  targetEpisodes: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  createdAt: string;
}

export interface CalendarItemRecord {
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

export interface VideoProjectRecord {
  id: string;
  ideaId?: string | null;
  title: string;
  description: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  resolution: string;
  targetDurationSec: number;
  status: 'draft' | 'scripting' | 'storyboard' | 'editing' | 'rendering' | 'ready' | 'uploaded';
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
  opacity?: number;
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

export interface EditorTimelineRecord {
  projectId: string;
  fps: number;
  durationSec: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  tracks: TimelineTrack[];
  updatedAt: string;
}

export interface RenderJobRecord {
  id: string;
  projectId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'ffmpeg_unavailable';
  preset: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  progress: number;
  ffmpegCommand: string;
  outputPath?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface YouTubeUploadRecord {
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
  uploadStatus: 'draft' | 'uploading' | 'uploaded' | 'failed';
  youtubeVideoId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRunStepRecord {
  agentRole: AgentRole;
  sequenceOrder: number;
  providerUsed: string;
  modelUsed: string;
  status: 'pending' | 'running' | 'completed' | 'skipped' | 'failed';
  inputPayload: Record<string, unknown>;
  outputPayload?: Record<string, unknown>;
  errorMessage?: string;
  durationMs?: number;
  completedAt?: string;
}

export interface AgentRunRecord {
  id: string;
  workflowType: 'full_video_pipeline' | 'content_plan' | 'analytics_review' | 'seo_pack' | 'custom';
  objective: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  steps: AgentRunStepRecord[];
  finalSummary?: Record<string, unknown>;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface LearningHistoryRecord {
  id: string;
  videoIds: string[];
  category: 'hook' | 'pacing' | 'thumbnail' | 'title_ctr' | 'retention' | 'format';
  observation: string;
  hypothesis: string;
  recommendedExperiment: string;
  confidence: 'low' | 'medium' | 'high';
  causationDisclaimer: string;
  createdAt: string;
}

export interface QuotaEntryRecord {
  id: string;
  date: string;
  apiService: 'youtube_data_v3' | 'youtube_analytics_v2';
  endpoint: string;
  unitsUsed: number;
  createdAt: string;
}

export interface AppState {
  credentials: StoredCredential[];
  agentConfigs: AgentConfigRecord[];
  channelProfile: ChannelProfileRecord;
  series: ContentSeriesRecord[];
  ideas: ContentIdeaRecord[];
  calendar: CalendarItemRecord[];
  projects: VideoProjectRecord[];
  timelines: Record<string, EditorTimelineRecord>;
  renderJobs: RenderJobRecord[];
  uploads: YouTubeUploadRecord[];
  agentRuns: AgentRunRecord[];
  learningHistory: LearningHistoryRecord[];
  quotaEntries: QuotaEntryRecord[];
}

export const ALL_AGENT_ROLES: AgentRole[] = [
  'manager',
  'research',
  'script_writer',
  'video_director',
  'video_editor',
  'thumbnail_designer',
  'seo',
  'analytics',
  'quality_checker',
];

const DEFAULT_AGENT_INSTRUCTIONS: Record<AgentRole, string> = {
  manager: 'Coordinate specialized agents sequentially, pass concise context between steps, and produce an actionable summary.',
  research: 'Identify sharp audience angles, search intent clusters, and unanswered questions without inventing statistics.',
  script_writer: 'Write a compelling hook (first 5-15s), structured narrative body, pacing cues, and a clear call-to-action.',
  video_director: 'Translate the script into a shot-by-shot storyboard with camera framing, B-roll cues, and aspect-ratio composition.',
  video_editor: 'Create an edit decision list with cuts, pacing transitions, subtitle cadence, music ducking, and SFX timing.',
  thumbnail_designer: 'Propose 3 high-contrast thumbnail concepts with minimal text overlay (<=4 words) and focal composition.',
  seo: 'Craft clickable yet honest titles, structured descriptions with chapters, tags, and relevant hashtags.',
  analytics: 'Analyze only verified YouTube Analytics data provided. Clearly note when data is insufficient and avoid causal claims.',
  quality_checker: 'Audit script, metadata, and storyboard for clarity, policy compliance, pacing gaps, and upload readiness.',
};

function defaultState(): AppState {
  const now = new Date().toISOString();
  return {
    credentials: [],
    agentConfigs: ALL_AGENT_ROLES.map((role) => ({
      agentRole: role,
      credentialId: null,
      modelOverride: null,
      systemInstructions: DEFAULT_AGENT_INSTRUCTIONS[role],
      isEnabled: true,
      updatedAt: now,
    })),
    channelProfile: {
      niche: '',
      targetAudience: '',
      toneAndStyle: 'Clear, engaging, and practical',
      preferredFormats: ['long_form', 'shorts'],
      postingCadence: '2 videos/week',
      goals: 'Grow consistent watch time and repeat viewers',
      updatedAt: now,
    },
    series: [],
    ideas: [],
    calendar: [],
    projects: [],
    timelines: {},
    renderJobs: [],
    uploads: [],
    agentRuns: [],
    learningHistory: [],
    quotaEntries: [],
  };
}

const STATE_FILE = path.join(env.mediaStorageDir, 'workspace-state.json');

let memoryState: AppState | null = null;

export async function loadState(): Promise<AppState> {
  if (memoryState) return memoryState;
  await fs.mkdir(env.mediaStorageDir, { recursive: true });
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    memoryState = { ...defaultState(), ...JSON.parse(raw) } as AppState;
  } catch {
    memoryState = defaultState();
    await saveState(memoryState);
  }
  return memoryState;
}

export async function saveState(state: AppState): Promise<void> {
  memoryState = state;
  await fs.mkdir(env.mediaStorageDir, { recursive: true });
  await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export function newId(): string {
  return crypto.randomUUID();
}
