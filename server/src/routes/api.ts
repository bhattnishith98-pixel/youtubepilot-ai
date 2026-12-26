import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { env, isGoogleOAuthConfigured } from '../config/env.js';
import { checkDatabaseHealth } from '../db/index.js';
import { AI_PROVIDERS } from '../services/aiProvider.js';
import { buildFFmpegCommand, checkFFmpegStatus } from '../services/ffmpegService.js';
import {
  ALL_AGENT_ROLES,
  loadState,
  newId,
  saveState,
  type AgentRole,
  type EditorTimelineRecord,
  type VideoProjectRecord,
} from '../services/stateStore.js';
import {
  buildGoogleOAuthUrl,
  computeUploadApprovalHash,
  getApiCapabilities,
  verifyUploadApproval,
} from '../services/youtubeService.js';
import { runManagerOrchestration } from '../agents/managerAgent.js';
import { encryptSecret, keyHint } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

export const apiRouter = Router();

// 1. Health & System Diagnostics
apiRouter.get('/health', async (_req: Request, res: Response) => {
  const [db, ffmpeg] = await Promise.all([checkDatabaseHealth(), checkFFmpegStatus()]);
  res.json({
    status: 'ok',
    service: 'YouTubePilot AI API',
    timestamp: new Date().toISOString(),
    diagnostics: {
      database: db,
      ffmpeg,
      googleOAuthConfigured: isGoogleOAuthConfigured(),
      encryptionKeyEphemeral: env.encryptionKeyEphemeral,
      nodeVersion: process.version,
    },
  });
});

// 2. Auth & Google OAuth 2.0
apiRouter.get('/auth/google/url', (_req: Request, res: Response) => {
  const state = newId();
  const url = buildGoogleOAuthUrl(state);
  if (!url) {
    res.json({
      configured: false,
      url: null,
      message:
        'Google OAuth 2.0 credentials are not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.',
    });
    return;
  }
  res.json({ configured: true, url, state });
});

apiRouter.get('/auth/session', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({
    authenticated: false,
    oauthConfigured: isGoogleOAuthConfigured(),
    channelConnected: false,
    channelProfile: state.channelProfile,
    message: isGoogleOAuthConfigured()
      ? 'Ready to sign in with Google OAuth 2.0.'
      : 'Configure Google OAuth 2.0 credentials to connect your live YouTube channel.',
  });
});

// 3. Channel Profile (Niche, Audience, Cadence)
apiRouter.get('/channels/profile', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({ profile: state.channelProfile });
});

apiRouter.put('/channels/profile', async (req: Request, res: Response) => {
  const schema = z.object({
    niche: z.string().max(200),
    targetAudience: z.string().max(300).optional().default(''),
    toneAndStyle: z.string().max(200).optional().default(''),
    preferredFormats: z.array(z.enum(['long_form', 'shorts'])).optional().default(['long_form', 'shorts']),
    postingCadence: z.string().max(100).optional().default('weekly'),
    goals: z.string().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid channel profile', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  state.channelProfile = { ...parsed.data, updatedAt: new Date().toISOString() };
  await saveState(state);
  res.json({ profile: state.channelProfile });
});

// 4. Encrypted AI API Credentials (keys are NEVER returned)
apiRouter.get('/credentials/providers', (_req: Request, res: Response) => {
  res.json({ providers: AI_PROVIDERS });
});

apiRouter.get('/credentials', async (_req: Request, res: Response) => {
  const state = await loadState();
  const masked = state.credentials.map((c) => ({
    id: c.id,
    provider: c.provider,
    label: c.label,
    baseUrl: c.baseUrl,
    defaultModel: c.defaultModel,
    keyHint: c.keyHint,
    isActive: c.isActive,
    createdAt: c.createdAt,
  }));
  res.json({ credentials: masked });
});

apiRouter.post('/credentials', async (req: Request, res: Response) => {
  const schema = z.object({
    provider: z.enum(['openai', 'anthropic', 'gemini', 'openrouter', 'custom']),
    label: z.string().min(1).max(80),
    apiKey: z.string().min(8).max(500),
    defaultModel: z.string().min(1).max(120),
    baseUrl: z.string().url().optional().or(z.literal('')),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credential payload', details: parsed.error.flatten() });
    return;
  }
  const encrypted = encryptSecret(parsed.data.apiKey);
  const state = await loadState();
  const record = {
    id: newId(),
    provider: parsed.data.provider,
    label: parsed.data.label,
    baseUrl: parsed.data.baseUrl || undefined,
    defaultModel: parsed.data.defaultModel,
    encryptedApiKey: encrypted.ciphertext,
    iv: encrypted.iv,
    authTag: encrypted.authTag,
    keyHint: keyHint(parsed.data.apiKey),
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  state.credentials.push(record);
  await saveState(state);
  logger.info('Saved encrypted AI provider credential', { provider: record.provider, label: record.label });
  res.status(201).json({
    credential: {
      id: record.id,
      provider: record.provider,
      label: record.label,
      baseUrl: record.baseUrl,
      defaultModel: record.defaultModel,
      keyHint: record.keyHint,
      isActive: record.isActive,
      createdAt: record.createdAt,
    },
  });
});

apiRouter.delete('/credentials/:id', async (req: Request, res: Response) => {
  const state = await loadState();
  state.credentials = state.credentials.filter((c) => c.id !== req.params.id);
  for (const cfg of state.agentConfigs) {
    if (cfg.credentialId === req.params.id) cfg.credentialId = null;
  }
  await saveState(state);
  res.json({ deleted: true });
});

// 5. AI Agent Control Center
apiRouter.get('/agents/configs', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({ configs: state.agentConfigs, roles: ALL_AGENT_ROLES });
});

apiRouter.put('/agents/configs/:role', async (req: Request, res: Response) => {
  const role = req.params.role as AgentRole;
  if (!ALL_AGENT_ROLES.includes(role)) {
    res.status(404).json({ error: 'Unknown agent role' });
    return;
  }
  const schema = z.object({
    credentialId: z.string().nullable().optional(),
    modelOverride: z.string().nullable().optional(),
    systemInstructions: z.string().max(1500).optional(),
    isEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agent config', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  const cfg = state.agentConfigs.find((c) => c.agentRole === role);
  if (!cfg) {
    res.status(404).json({ error: 'Agent config not found' });
    return;
  }
  if (parsed.data.credentialId !== undefined) cfg.credentialId = parsed.data.credentialId;
  if (parsed.data.modelOverride !== undefined) cfg.modelOverride = parsed.data.modelOverride;
  if (parsed.data.systemInstructions !== undefined) cfg.systemInstructions = parsed.data.systemInstructions;
  if (parsed.data.isEnabled !== undefined) cfg.isEnabled = parsed.data.isEnabled;
  cfg.updatedAt = new Date().toISOString();
  await saveState(state);
  res.json({ config: cfg });
});

apiRouter.get('/agents/runs', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({ runs: state.agentRuns });
});

apiRouter.post('/agents/runs', async (req: Request, res: Response) => {
  const schema = z.object({
    workflowType: z.enum(['full_video_pipeline', 'content_plan', 'analytics_review', 'seo_pack', 'custom']),
    objective: z.string().min(3).max(500),
    aspectRatio: z.enum(['16:9', '9:16', '1:1']).optional(),
    selectedAgents: z.array(z.enum(ALL_AGENT_ROLES as [AgentRole, ...AgentRole[]])).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid run request', details: parsed.error.flatten() });
    return;
  }
  const run = await runManagerOrchestration(parsed.data);
  res.status(201).json({ run });
});

// 6. Content Planner (Ideas, Series, Calendar)
apiRouter.get('/planner/overview', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({
    profile: state.channelProfile,
    series: state.series,
    ideas: state.ideas,
    calendar: state.calendar,
  });
});

apiRouter.post('/planner/ideas', async (req: Request, res: Response) => {
  const schema = z.object({
    title: z.string().min(2).max(160),
    angle: z.string().max(400).optional().default(''),
    hookIdea: z.string().max(300).optional().default(''),
    format: z.enum(['long_form', 'shorts']).optional().default('long_form'),
    seriesId: z.string().nullable().optional(),
    priority: z.number().int().min(1).max(5).optional().default(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid idea payload', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  const idea = {
    id: newId(),
    ...parsed.data,
    source: 'user' as const,
    status: 'backlog' as const,
    createdAt: new Date().toISOString(),
  };
  state.ideas.unshift(idea);
  await saveState(state);
  res.status(201).json({ idea });
});

apiRouter.post('/planner/ideas/generate', async (req: Request, res: Response) => {
  const schema = z.object({
    niche: z.string().min(2).max(200),
    count: z.number().int().min(1).max(6).optional().default(3),
    format: z.enum(['long_form', 'shorts']).optional().default('long_form'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid generate request', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  state.channelProfile.niche = parsed.data.niche;
  state.channelProfile.updatedAt = new Date().toISOString();

  const templates = [
    {
      title: `${parsed.data.niche}: 5 Common Mistakes That Slow Down Results`,
      angle: 'Contrast common beginner errors with clean practical fixes',
      hookIdea: 'If you are doing #2 right now, changing it alone saves hours.',
    },
    {
      title: `My Complete ${parsed.data.niche} Workflow (Step-by-Step)`,
      angle: 'Actionable behind-the-scenes breakdown viewers can replicate',
      hookIdea: 'Here is the exact checklist I follow from blank page to finished result.',
    },
    {
      title: `${parsed.data.niche} Tools Tested: What Is Actually Worth It?`,
      angle: 'Honest comparison focusing on real trade-offs, not hype',
      hookIdea: 'I narrowed down dozens of options to the few that actually matter.',
    },
    {
      title: `Start ${parsed.data.niche} From Zero: 30-Day Roadmap`,
      angle: 'Week-by-week realistic plan for beginners',
      hookIdea: 'Skip the overwhelm — focus on one milestone per week.',
    },
    {
      title: `Quick ${parsed.data.niche} Tip Most People Miss`,
      angle: 'High-retention focused breakdown of a single leverage point',
      hookIdea: 'This 30-second tweak makes an immediate noticeable difference.',
    },
    {
      title: `${parsed.data.niche} Q&A: Answering Your Hardest Questions`,
      angle: 'Direct response to audience pain points and comments',
      hookIdea: 'You asked how to handle the trickiest part — let us break it down.',
    },
  ];

  const created = templates.slice(0, parsed.data.count).map((t) => ({
    id: newId(),
    title: t.title,
    angle: t.angle,
    hookIdea: t.hookIdea,
    format: parsed.data.format,
    source: 'ai_generated' as const,
    status: 'planned' as const,
    priority: 3,
    createdAt: new Date().toISOString(),
  }));

  state.ideas.unshift(...created);
  await saveState(state);
  res.status(201).json({ ideas: created });
});

apiRouter.post('/planner/series', async (req: Request, res: Response) => {
  const schema = z.object({
    title: z.string().min(2).max(120),
    theme: z.string().max(300).optional().default(''),
    targetEpisodes: z.number().int().min(1).max(50).optional().default(4),
    aspectRatio: z.enum(['16:9', '9:16', '1:1']).optional().default('16:9'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid series payload', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  const series = { id: newId(), ...parsed.data, createdAt: new Date().toISOString() };
  state.series.unshift(series);
  await saveState(state);
  res.status(201).json({ series });
});

apiRouter.post('/planner/calendar', async (req: Request, res: Response) => {
  const schema = z.object({
    ideaId: z.string().nullable().optional(),
    title: z.string().min(2).max(160),
    scheduledDate: z.string().min(8).max(20),
    publishTime: z.string().max(20).optional().default('18:00'),
    format: z.enum(['long_form', 'shorts']).optional().default('long_form'),
    notes: z.string().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calendar item', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  const item = { id: newId(), ...parsed.data, status: 'scheduled' as const };
  state.calendar.push(item);
  state.calendar.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  await saveState(state);
  res.status(201).json({ item });
});

// 7. Video Production Studio
function defaultTimelineForProject(project: VideoProjectRecord): EditorTimelineRecord {
  const dur = project.targetDurationSec || 60;
  return {
    projectId: project.id,
    fps: 30,
    durationSec: dur,
    aspectRatio: project.aspectRatio,
    updatedAt: new Date().toISOString(),
    tracks: (() => {
      const introDur = Math.min(12, Number((dur * 0.25).toFixed(2)));
      const outroDur = Math.max(5, Number((dur * 0.2).toFixed(2)));
      const bodyDur = Math.max(5, Number((dur - introDur - outroDur).toFixed(2)));
      return [
        {
          id: newId(),
          type: 'video' as const,
          name: 'Video / Visuals',
          muted: false,
          locked: false,
          clips: [
            {
              id: newId(),
              label: 'Intro Hook',
              startSec: 0,
              durationSec: introDur,
              trimStartSec: 0,
              color: '#e5484d',
              filter: 'none',
              transition: 'crossfade',
              keyframes: [{ timeSec: 0, property: 'scale' as const, value: 1.0 }],
            },
            {
              id: newId(),
              label: 'Main Body',
              startSec: introDur,
              durationSec: bodyDur,
              trimStartSec: 0,
              color: '#3b82f6',
              filter: 'cinematic',
              transition: 'cut',
            },
            {
              id: newId(),
              label: 'Recap & CTA',
              startSec: Number((introDur + bodyDur).toFixed(2)),
              durationSec: outroDur,
              trimStartSec: 0,
              color: '#10b981',
              filter: 'none',
              transition: 'fade_out',
            },
          ],
        },
        {
          id: newId(),
          type: 'voiceover' as const,
          name: 'Voiceover',
          muted: false,
          locked: false,
          clips: [
            {
              id: newId(),
              label: 'Primary Narration',
              startSec: 0,
              durationSec: dur,
              trimStartSec: 0,
              color: '#d97706',
              volume: 1.0,
            },
          ],
        },
        {
          id: newId(),
          type: 'music' as const,
          name: 'Background Music',
          muted: false,
          locked: false,
          clips: [
            {
              id: newId(),
              label: project.audioSettings.musicTrack || 'Ambient Bed',
              startSec: 0,
              durationSec: dur,
              trimStartSec: 0,
              color: '#0891b2',
              volume: 0.22,
            },
          ],
        },
        {
          id: newId(),
          type: 'text' as const,
          name: 'Text & Subtitles',
          muted: false,
          locked: false,
          clips: [
            {
              id: newId(),
              label: 'Hook Caption',
              startSec: 0,
              durationSec: 6,
              trimStartSec: 0,
              color: '#475569',
              textContent: project.title,
            },
          ],
        },
      ];
    })(),
  };
}

apiRouter.get('/production/projects', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({ projects: state.projects });
});

apiRouter.post('/production/projects', async (req: Request, res: Response) => {
  const schema = z.object({
    title: z.string().min(2).max(160),
    description: z.string().max(1000).optional().default(''),
    aspectRatio: z.enum(['16:9', '9:16', '1:1']).optional().default('16:9'),
    targetDurationSec: z.number().int().min(10).max(3600).optional().default(60),
    ideaId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project payload', details: parsed.error.flatten() });
    return;
  }
  const now = new Date().toISOString();
  const resolutionMap = { '16:9': '1920x1080', '9:16': '1080x1920', '1:1': '1080x1080' };
  const project: VideoProjectRecord = {
    id: newId(),
    ideaId: parsed.data.ideaId ?? null,
    title: parsed.data.title,
    description: parsed.data.description,
    aspectRatio: parsed.data.aspectRatio,
    resolution: resolutionMap[parsed.data.aspectRatio],
    targetDurationSec: parsed.data.targetDurationSec,
    status: 'draft',
    storyboard: [
      {
        sceneNumber: 1,
        durationSec: Math.round(parsed.data.targetDurationSec * 0.2),
        narration: `Opening hook introducing "${parsed.data.title}".`,
        visualPrompt: 'Crisp high-contrast opening visual with subtle push-in motion',
        cameraDirection: 'Medium close-up',
        bRollCue: 'Quick preview of final result',
        sfxCue: 'Subtle riser + soft pop',
        transition: 'crossfade',
      },
      {
        sceneNumber: 2,
        durationSec: Math.round(parsed.data.targetDurationSec * 0.6),
        narration: 'Step-by-step core explanation with clear visual demonstrations.',
        visualPrompt: 'Clean annotated screen visual or b-roll sequence',
        cameraDirection: 'Wide / screen recording',
        bRollCue: 'Callout highlights on key actions',
        sfxCue: 'Light click transitions',
        transition: 'cut',
      },
      {
        sceneNumber: 3,
        durationSec: Math.round(parsed.data.targetDurationSec * 0.2),
        narration: 'Concise recap and single clear next step.',
        visualPrompt: 'Summary end-card with clean breathing room',
        cameraDirection: 'Medium shot',
        bRollCue: 'End-screen recommendation slot',
        sfxCue: 'Soft chime',
        transition: 'fade_out',
      },
    ],
    script: {
      version: 1,
      hook: `Stop overcomplicating ${parsed.data.title}. Here is the clean approach you can use right away.`,
      body: '1. Clarify the exact outcome.\n2. Walk through the repeatable 3-step method.\n3. Highlight the common trap to avoid.',
      cta: 'Subscribe for practical weekly breakdowns and watch the linked follow-up next.',
      voiceoverNotes: 'Conversational pace, brief pause after the hook, clear emphasis on numbered steps.',
      createdAt: now,
    },
    audioSettings: {
      voiceoverEnabled: true,
      voiceStyle: 'Warm, clear studio narrator',
      musicTrack: 'Minimal Pulse (Ambient)',
      musicVolumeDb: -18,
      sfxEnabled: true,
      subtitlesEnabled: true,
    },
    createdAt: now,
    updatedAt: now,
  };

  const state = await loadState();
  state.projects.unshift(project);
  state.timelines[project.id] = defaultTimelineForProject(project);
  await saveState(state);
  res.status(201).json({ project, timeline: state.timelines[project.id] });
});

// 8. Built-in Video Editor & FFmpeg Render Jobs
apiRouter.get('/editor/ffmpeg-status', async (_req: Request, res: Response) => {
  const status = await checkFFmpegStatus();
  res.json(status);
});

apiRouter.get('/editor/timelines/:projectId', async (req: Request, res: Response) => {
  const state = await loadState();
  let timeline = state.timelines[req.params.projectId];
  if (!timeline) {
    const project = state.projects.find((p) => p.id === req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    timeline = defaultTimelineForProject(project);
    state.timelines[project.id] = timeline;
    await saveState(state);
  }
  const jobs = state.renderJobs.filter((j) => j.projectId === req.params.projectId);
  res.json({ timeline, renderJobs: jobs });
});

apiRouter.put('/editor/timelines/:projectId', async (req: Request, res: Response) => {
  const state = await loadState();
  const project = state.projects.find((p) => p.id === req.params.projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const body = req.body as Partial<EditorTimelineRecord>;
  if (!body || !Array.isArray(body.tracks)) {
    res.status(400).json({ error: 'Timeline tracks array is required' });
    return;
  }
  const updated: EditorTimelineRecord = {
    projectId: project.id,
    fps: Number(body.fps ?? 30),
    durationSec: Number(body.durationSec ?? project.targetDurationSec),
    aspectRatio: body.aspectRatio ?? project.aspectRatio,
    tracks: body.tracks,
    updatedAt: new Date().toISOString(),
  };
  state.timelines[project.id] = updated;
  project.aspectRatio = updated.aspectRatio;
  project.updatedAt = updated.updatedAt;
  await saveState(state);
  res.json({ timeline: updated });
});

apiRouter.post('/editor/render', async (req: Request, res: Response) => {
  const schema = z.object({
    projectId: z.string(),
    preset: z.enum(['1080p_h264', '1080p_60_h264', '4k_h264']).optional().default('1080p_h264'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid render request' });
    return;
  }
  const state = await loadState();
  const timeline = state.timelines[parsed.data.projectId];
  if (!timeline) {
    res.status(404).json({ error: 'Timeline not found for project' });
    return;
  }
  const ffmpegStatus = await checkFFmpegStatus();
  const outputFileName = `export-${parsed.data.projectId.slice(0, 8)}-${Date.now()}.mp4`;
  const command = buildFFmpegCommand(timeline, parsed.data.preset, outputFileName);

  const job = {
    id: newId(),
    projectId: parsed.data.projectId,
    status: ffmpegStatus.available ? ('queued' as const) : ('ffmpeg_unavailable' as const),
    preset: parsed.data.preset,
    aspectRatio: timeline.aspectRatio,
    progress: 0,
    ffmpegCommand: command,
    errorMessage: ffmpegStatus.available ? undefined : ffmpegStatus.message,
    createdAt: new Date().toISOString(),
  };
  state.renderJobs.unshift(job);
  await saveState(state);
  res.status(201).json({ job, ffmpegStatus });
});

// 9. YouTube Management (Strict Explicit Approval Gate)
apiRouter.get('/youtube/capabilities', (_req: Request, res: Response) => {
  res.json(getApiCapabilities());
});

apiRouter.get('/youtube/quota', async (_req: Request, res: Response) => {
  const state = await loadState();
  const today = new Date().toISOString().slice(0, 10);
  const todayEntries = state.quotaEntries.filter((q) => q.date === today);
  const usedToday = todayEntries.reduce((sum, e) => sum + e.unitsUsed, 0);
  res.json({
    date: today,
    usedUnits: usedToday,
    dailyLimit: env.youtubeDailyQuotaLimit,
    remainingUnits: Math.max(0, env.youtubeDailyQuotaLimit - usedToday),
    entries: todayEntries,
  });
});

apiRouter.get('/youtube/uploads', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({ uploads: state.uploads });
});

apiRouter.post('/youtube/uploads/prepare', async (req: Request, res: Response) => {
  const schema = z.object({
    projectId: z.string().nullable().optional(),
    title: z.string().min(2).max(100),
    description: z.string().max(5000).optional().default(''),
    tags: z.array(z.string().max(40)).optional().default([]),
    categoryId: z.string().optional().default('22'),
    privacyStatus: z.enum(['private', 'unlisted', 'public']).optional().default('private'),
    scheduledPublishAt: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload metadata', details: parsed.error.flatten() });
    return;
  }
  const now = new Date().toISOString();
  const upload = {
    id: newId(),
    projectId: parsed.data.projectId ?? null,
    title: parsed.data.title,
    description: parsed.data.description,
    tags: parsed.data.tags,
    categoryId: parsed.data.categoryId,
    privacyStatus: parsed.data.privacyStatus,
    scheduledPublishAt: parsed.data.scheduledPublishAt ?? null,
    approvalStatus: 'pending_review' as const,
    approvedByUserAt: null,
    approvedPayloadHash: null,
    uploadStatus: 'draft' as const,
    youtubeVideoId: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  const state = await loadState();
  state.uploads.unshift(upload);
  await saveState(state);
  res.status(201).json({ upload });
});

apiRouter.post('/youtube/uploads/:id/approve', async (req: Request, res: Response) => {
  const schema = z.object({ confirmed: z.literal(true) });
  if (!schema.safeParse(req.body).success) {
    res.status(400).json({ error: 'Explicit confirmation (confirmed: true) is required to approve upload.' });
    return;
  }
  const state = await loadState();
  const upload = state.uploads.find((u) => u.id === req.params.id);
  if (!upload) {
    res.status(404).json({ error: 'Upload draft not found' });
    return;
  }
  upload.approvalStatus = 'approved';
  upload.approvedByUserAt = new Date().toISOString();
  upload.approvedPayloadHash = computeUploadApprovalHash(upload);
  upload.updatedAt = upload.approvedByUserAt;
  await saveState(state);
  logger.info('User explicitly approved YouTube upload payload', { uploadId: upload.id });
  res.json({ upload });
});

apiRouter.post('/youtube/uploads/:id/publish', async (req: Request, res: Response) => {
  const state = await loadState();
  const upload = state.uploads.find((u) => u.id === req.params.id);
  if (!upload) {
    res.status(404).json({ error: 'Upload draft not found' });
    return;
  }
  const approval = verifyUploadApproval(upload);
  if (!approval.ok) {
    res.status(403).json({ error: approval.reason });
    return;
  }
  if (!isGoogleOAuthConfigured()) {
    res.status(400).json({
      error:
        'Upload approved locally, but Google OAuth 2.0 is not configured yet. Connect your YouTube account in Settings to execute the official videos.insert upload.',
    });
    return;
  }
  res.json({
    status: 'ready_for_oauth_upload',
    message: 'Approval verified. Connect an active Google OAuth session to stream the rendered MP4 to YouTube Data API v3.',
    upload,
  });
});

// 10. Official Analytics & Self-Improving AI (NO fake analytics)
apiRouter.get('/analytics/summary', async (_req: Request, res: Response) => {
  const state = await loadState();
  res.json({
    connected: false,
    oauthConfigured: isGoogleOAuthConfigured(),
    dataSource: 'official_youtube_analytics_api_v2',
    message:
      'No YouTube channel is currently connected. Connect your channel via Google OAuth 2.0 to view real views, impressions, CTR, watch time, retention curves, and Shorts metrics. Mock analytics are never shown as real data.',
    metrics: null,
    videos: [],
    learningHistory: state.learningHistory,
    causationPolicy: 'Observational pattern only — analytics correlations do not prove causation.',
  });
});

apiRouter.post('/analytics/learning-history', async (req: Request, res: Response) => {
  const schema = z.object({
    category: z.enum(['hook', 'pacing', 'thumbnail', 'title_ctr', 'retention', 'format']),
    observation: z.string().min(5).max(500),
    hypothesis: z.string().min(5).max(500),
    recommendedExperiment: z.string().min(5).max(500),
    confidence: z.enum(['low', 'medium', 'high']).optional().default('low'),
    videoIds: z.array(z.string()).optional().default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid learning entry', details: parsed.error.flatten() });
    return;
  }
  const state = await loadState();
  const entry = {
    id: newId(),
    ...parsed.data,
    causationDisclaimer: 'Observational pattern only — analytics correlations do not prove causation.',
    createdAt: new Date().toISOString(),
  };
  state.learningHistory.unshift(entry);
  await saveState(state);
  res.status(201).json({ entry });
});
