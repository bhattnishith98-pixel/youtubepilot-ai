import type {
  AgentConfig,
  AgentRole,
  AgentRun,
  CalendarItem,
  ChannelProfile,
  ContentIdea,
  ContentSeries,
  EditorTimeline,
  LearningEntry,
  MaskedCredential,
  ProviderMeta,
  RenderJob,
  VideoProject,
  YouTubeUpload,
} from '../types';

const OFFLINE_KEY = 'ytp_offline_workspace_v1';

const ALL_ROLES: AgentRole[] = [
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

const DEFAULT_INSTRUCTIONS: Record<AgentRole, string> = {
  manager: 'Coordinate specialized agents sequentially and summarize the production plan.',
  research: 'Identify audience angles, search intent, and key viewer questions without inventing stats.',
  script_writer: 'Write a crisp hook (0–15s), structured body, pacing cues, and clear CTA.',
  video_director: 'Build a shot-by-shot storyboard with camera direction and B-roll cues.',
  video_editor: 'Create an edit decision list with cuts, subtitles, music ducking, and SFX timing.',
  thumbnail_designer: 'Propose 3 high-contrast thumbnail concepts with minimal overlay text.',
  seo: 'Craft honest titles, descriptions with chapters, tags, and hashtags.',
  analytics: 'Analyze verified YouTube Analytics data only; never claim correlation proves causation.',
  quality_checker: 'Audit script, metadata, and aspect ratio for upload readiness.',
};

const PROVIDERS: ProviderMeta[] = [
  { id: 'openai', name: 'OpenAI', defaultBaseUrl: 'https://api.openai.com/v1', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1-mini'] },
  { id: 'anthropic', name: 'Anthropic', defaultBaseUrl: 'https://api.anthropic.com/v1', models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'] },
  { id: 'gemini', name: 'Google Gemini', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta', models: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
  { id: 'openrouter', name: 'OpenRouter', defaultBaseUrl: 'https://openrouter.ai/api/v1', models: ['openai/gpt-4o-mini', 'google/gemini-2.5-flash'] },
  { id: 'custom', name: 'Custom (OpenAI-compatible)', defaultBaseUrl: '', models: ['default'] },
];

interface OfflineState {
  profile: ChannelProfile;
  credentials: MaskedCredential[];
  agentConfigs: AgentConfig[];
  agentRuns: AgentRun[];
  series: ContentSeries[];
  ideas: ContentIdea[];
  calendar: CalendarItem[];
  projects: VideoProject[];
  timelines: Record<string, EditorTimeline>;
  renderJobs: RenderJob[];
  uploads: YouTubeUpload[];
  learningHistory: LearningEntry[];
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic non-crypto checksum for older WebViews
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `local-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function defaultState(): OfflineState {
  const now = new Date().toISOString();
  return {
    profile: {
      niche: '',
      targetAudience: '',
      toneAndStyle: 'Clear, engaging, and practical',
      preferredFormats: ['long_form', 'shorts'],
      postingCadence: '2 videos/week',
      goals: 'Grow consistent watch time and repeat viewers',
      updatedAt: now,
    },
    credentials: [],
    agentConfigs: ALL_ROLES.map((role) => ({
      agentRole: role,
      credentialId: null,
      modelOverride: null,
      systemInstructions: DEFAULT_INSTRUCTIONS[role],
      isEnabled: true,
      updatedAt: now,
    })),
    agentRuns: [],
    series: [],
    ideas: [],
    calendar: [],
    projects: [],
    timelines: {},
    renderJobs: [],
    uploads: [],
    learningHistory: [],
  };
}

function loadStore(): OfflineState {
  try {
    const raw = window.localStorage.getItem(OFFLINE_KEY);
    if (!raw) {
      const s = defaultState();
      saveStore(s);
      return s;
    }
    return { ...defaultState(), ...(JSON.parse(raw) as Partial<OfflineState>) };
  } catch {
    return defaultState();
  }
}

function saveStore(s: OfflineState): void {
  try {
    window.localStorage.setItem(OFFLINE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota issues
  }
}

function defaultTimeline(project: VideoProject): EditorTimeline {
  const dur = project.targetDurationSec || 60;
  const introDur = Math.min(12, Number((dur * 0.25).toFixed(2)));
  const outroDur = Math.max(5, Number((dur * 0.2).toFixed(2)));
  const bodyDur = Math.max(5, Number((dur - introDur - outroDur).toFixed(2)));

  return {
    projectId: project.id,
    fps: 30,
    durationSec: dur,
    aspectRatio: project.aspectRatio,
    updatedAt: new Date().toISOString(),
    tracks: [
      {
        id: uid(),
        type: 'video',
        name: 'Video / Visuals',
        muted: false,
        locked: false,
        clips: [
          {
            id: uid(),
            label: 'Intro Hook',
            startSec: 0,
            durationSec: introDur,
            trimStartSec: 0,
            color: '#e5484d',
            filter: 'none',
            transition: 'crossfade',
            keyframes: [{ timeSec: 0, property: 'scale', value: 1.0 }],
          },
          {
            id: uid(),
            label: 'Main Body',
            startSec: introDur,
            durationSec: bodyDur,
            trimStartSec: 0,
            color: '#3b82f6',
            filter: 'cinematic',
            transition: 'cut',
          },
          {
            id: uid(),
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
        id: uid(),
        type: 'voiceover',
        name: 'Voiceover',
        muted: false,
        locked: false,
        clips: [{ id: uid(), label: 'Primary Narration', startSec: 0, durationSec: dur, trimStartSec: 0, color: '#d97706', volume: 1.0 }],
      },
      {
        id: uid(),
        type: 'music',
        name: 'Background Music',
        muted: false,
        locked: false,
        clips: [{ id: uid(), label: project.audioSettings.musicTrack || 'Ambient Bed', startSec: 0, durationSec: dur, trimStartSec: 0, color: '#0891b2', volume: 0.22 }],
      },
      {
        id: uid(),
        type: 'text',
        name: 'Text & Subtitles',
        muted: false,
        locked: false,
        clips: [{ id: uid(), label: 'Hook Caption', startSec: 0, durationSec: Math.min(6, dur), trimStartSec: 0, color: '#475569', textContent: project.title }],
      },
    ],
  };
}

function blueprintForRole(role: AgentRole, objective: string, niche: string, aspectRatio: string): Record<string, unknown> {
  const n = niche || 'general creator niche';
  switch (role) {
    case 'research':
      return {
        mode: 'on_device_blueprint',
        angles: [
          `Beginner-friendly breakdown: ${objective}`,
          `Top mistakes to avoid in ${n}`,
          'Step-by-step practical demo with clear checkpoints',
        ],
      };
    case 'script_writer':
      return {
        mode: 'on_device_blueprint',
        hook: `Most creators approach "${objective}" backwards — here is a cleaner 3-step structure.`,
        sections: [
          { title: 'Hook', timecode: '0:00–0:15' },
          { title: 'Setup', timecode: '0:15–0:45' },
          { title: 'Core 3 Steps', timecode: '0:45–4:00' },
          { title: 'Recap & CTA', timecode: '4:00–4:30' },
        ],
      };
    case 'video_director':
      return {
        mode: 'on_device_blueprint',
        aspectRatio,
        scenes: [
          { sceneNumber: 1, durationSec: 8, camera: 'Medium close-up', visual: 'Opening hook + title card' },
          { sceneNumber: 2, durationSec: 20, camera: 'B-roll / screen', visual: 'Core demonstration' },
          { sceneNumber: 3, durationSec: 12, camera: 'Medium shot', visual: 'Recap & end-screen' },
        ],
      };
    case 'video_editor':
      return {
        mode: 'on_device_blueprint',
        edl: ['Tight cuts every 2–4s in first 15s', 'Duck music to -18dB under voiceover', 'Add crisp mobile-readable subtitles'],
      };
    case 'thumbnail_designer':
      return {
        mode: 'on_device_blueprint',
        concepts: [
          { overlayText: 'STOP DOING THIS', style: 'Before/After contrast' },
          { overlayText: '3 STEPS', style: 'Minimal focal subject' },
          { overlayText: 'THE REAL FIX', style: 'Single bold object' },
        ],
      };
    case 'seo':
      return {
        mode: 'on_device_blueprint',
        titleCandidates: [`${objective} (Practical Guide)`, `How to Master ${objective}`],
        tags: [n, 'youtube guide', 'workflow'],
      };
    case 'analytics':
      return {
        mode: 'on_device_blueprint',
        status: 'awaiting_verified_youtube_data',
        causationDisclaimer: 'Observational pattern only — analytics correlations do not prove causation.',
      };
    default:
      return {
        mode: 'on_device_blueprint',
        checklist: [
          { item: 'No misleading clickbait or invented metrics', passed: true },
          { item: 'Explicit user approval required before upload', passed: true },
        ],
      };
  }
}

const PIPELINES: Record<AgentRun['workflowType'], AgentRole[]> = {
  full_video_pipeline: ['research', 'script_writer', 'video_director', 'video_editor', 'thumbnail_designer', 'seo', 'quality_checker'],
  content_plan: ['research', 'seo', 'quality_checker'],
  analytics_review: ['analytics', 'research', 'quality_checker'],
  seo_pack: ['research', 'thumbnail_designer', 'seo', 'quality_checker'],
  custom: ['manager'],
};

function buildFfmpegCmd(timeline: EditorTimeline, preset: string): string {
  const dims =
    timeline.aspectRatio === '9:16'
      ? preset.includes('4k') ? '2160x3840' : '1080x1920'
      : timeline.aspectRatio === '1:1'
      ? preset.includes('4k') ? '2160x2160' : '1080x1080'
      : preset.includes('4k') ? '3840x2160' : '1920x1080';
  const [w, h] = dims.split('x');
  return `ffmpeg -y -f lavfi -i color=c=0x111318:s=${dims}:r=${timeline.fps || 30}:d=${Math.max(1, Math.round(timeline.durationSec || 60))} -vf "scale=${w}:${h}" -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k export-${preset}.mp4`;
}

export async function handleOfflineRequest<T>(path: string, method: string, body?: Record<string, unknown>): Promise<T> {
  const s = loadStore();
  const now = new Date().toISOString();

  // Health
  if (path === '/api/health' && method === 'GET') {
    return {
      status: 'offline_mode',
      diagnostics: {
        database: { connected: false, message: 'Running on-device (localStorage). All changes stay on your phone.' },
        ffmpeg: { available: false, binary: 'ffmpeg', message: 'On-device mode generates inspectable FFmpeg commands.' },
        googleOAuthConfigured: false,
        encryptionKeyEphemeral: false,
        nodeVersion: 'android-offline',
      },
    } as T;
  }

  // Auth
  if (path === '/api/auth/google/url') {
    return {
      configured: false,
      url: null,
      message: 'Connect a deployed backend server in Settings to sign in with Google OAuth 2.0.',
    } as T;
  }

  // Channel profile
  if (path === '/api/channels/profile' && method === 'GET') return { profile: s.profile } as T;
  if (path === '/api/channels/profile' && method === 'PUT') {
    s.profile = { ...s.profile, ...(body as Partial<ChannelProfile>), updatedAt: now };
    saveStore(s);
    return { profile: s.profile } as T;
  }

  // Credentials (stored locally as masked metadata only in offline mode)
  if (path === '/api/credentials/providers' && method === 'GET') return { providers: PROVIDERS } as T;
  if (path === '/api/credentials' && method === 'GET') return { credentials: s.credentials } as T;
  if (path === '/api/credentials' && method === 'POST') {
    const rawKey = String(body?.apiKey ?? '');
    const hint = rawKey.length > 4 ? `••••${rawKey.slice(-4)}` : '****';
    const cred: MaskedCredential = {
      id: uid(),
      provider: (body?.provider as ProviderMeta['id']) ?? 'openai',
      label: String(body?.label ?? 'Local Key'),
      baseUrl: body?.baseUrl ? String(body.baseUrl) : undefined,
      defaultModel: String(body?.defaultModel ?? 'default'),
      keyHint: hint,
      isActive: true,
      createdAt: now,
    };
    s.credentials.push(cred);
    saveStore(s);
    return { credential: cred } as T;
  }
  if (path.startsWith('/api/credentials/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    s.credentials = s.credentials.filter((c) => c.id !== id);
    saveStore(s);
    return { deleted: true } as T;
  }

  // Agents
  if (path === '/api/agents/configs' && method === 'GET') return { configs: s.agentConfigs, roles: ALL_ROLES } as T;
  if (path.startsWith('/api/agents/configs/') && method === 'PUT') {
    const role = path.split('/').pop() as AgentRole;
    const cfg = s.agentConfigs.find((c) => c.agentRole === role);
    if (!cfg) throw new Error('Agent not found');
    Object.assign(cfg, body, { updatedAt: now });
    saveStore(s);
    return { config: cfg } as T;
  }
  if (path === '/api/agents/runs' && method === 'GET') return { runs: s.agentRuns } as T;
  if (path === '/api/agents/runs' && method === 'POST') {
    const workflowType = (body?.workflowType as AgentRun['workflowType']) ?? 'full_video_pipeline';
    const objective = String(body?.objective ?? 'Untitled objective');
    const ratio = String(body?.aspectRatio ?? '16:9');
    const roles = PIPELINES[workflowType] ?? PIPELINES.full_video_pipeline;
    const steps = roles.map((role, idx) => {
      const cfg = s.agentConfigs.find((c) => c.agentRole === role);
      if (cfg && !cfg.isEnabled) {
        return {
          agentRole: role,
          sequenceOrder: idx + 1,
          providerUsed: 'disabled',
          modelUsed: 'disabled',
          status: 'skipped' as const,
          outputPayload: { reason: 'Disabled in Control Center' },
          durationMs: 0,
        };
      }
      return {
        agentRole: role,
        sequenceOrder: idx + 1,
        providerUsed: 'on_device',
        modelUsed: 'local_blueprint',
        status: 'completed' as const,
        outputPayload: blueprintForRole(role, objective, s.profile.niche, ratio),
        durationMs: 12,
      };
    });
    const run: AgentRun = {
      id: uid(),
      workflowType,
      objective,
      status: 'completed',
      steps,
      finalSummary: {
        mode: 'on_device_blueprint',
        totalSteps: steps.length,
        completedSteps: steps.filter((st) => st.status === 'completed').length,
        failedSteps: 0,
        note: 'Executed offline on-device using structured planning blueprints.',
      },
      createdAt: now,
      completedAt: now,
    };
    s.agentRuns.unshift(run);
    saveStore(s);
    return { run } as T;
  }

  // Planner
  if (path === '/api/planner/overview' && method === 'GET') {
    return { profile: s.profile, series: s.series, ideas: s.ideas, calendar: s.calendar } as T;
  }
  if (path === '/api/planner/ideas' && method === 'POST') {
    const idea: ContentIdea = {
      id: uid(),
      title: String(body?.title ?? ''),
      angle: String(body?.angle ?? ''),
      hookIdea: String(body?.hookIdea ?? ''),
      format: (body?.format as 'long_form' | 'shorts') ?? 'long_form',
      source: 'user',
      status: 'backlog',
      priority: Number(body?.priority ?? 3),
      createdAt: now,
    };
    s.ideas.unshift(idea);
    saveStore(s);
    return { idea } as T;
  }
  if (path === '/api/planner/ideas/generate' && method === 'POST') {
    const niche = String(body?.niche ?? 'Creator');
    const format = (body?.format as 'long_form' | 'shorts') ?? 'long_form';
    const count = Math.min(6, Math.max(1, Number(body?.count ?? 3)));
    s.profile.niche = niche;
    s.profile.updatedAt = now;
    const templates = [
      { title: `${niche}: 5 Common Mistakes That Slow Down Results`, angle: 'Contrast beginner errors with practical fixes' },
      { title: `My Complete ${niche} Workflow (Step-by-Step)`, angle: 'Behind-the-scenes repeatable checklist' },
      { title: `${niche} Tools Tested: What Is Worth It?`, angle: 'Honest comparison focused on trade-offs' },
      { title: `Start ${niche} From Zero: 30-Day Roadmap`, angle: 'Week-by-week realistic milestones' },
    ];
    const created: ContentIdea[] = templates.slice(0, count).map((t) => ({
      id: uid(),
      title: t.title,
      angle: t.angle,
      hookIdea: 'Lead with the concrete outcome in the first 5 seconds.',
      format,
      source: 'ai_generated',
      status: 'planned',
      priority: 3,
      createdAt: now,
    }));
    s.ideas.unshift(...created);
    saveStore(s);
    return { ideas: created } as T;
  }
  if (path === '/api/planner/calendar' && method === 'POST') {
    const item: CalendarItem = {
      id: uid(),
      ideaId: body?.ideaId ? String(body.ideaId) : null,
      title: String(body?.title ?? ''),
      scheduledDate: String(body?.scheduledDate ?? now.slice(0, 10)),
      publishTime: String(body?.publishTime ?? '18:00'),
      format: (body?.format as 'long_form' | 'shorts') ?? 'long_form',
      status: 'scheduled',
    };
    s.calendar.push(item);
    s.calendar.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    saveStore(s);
    return { item } as T;
  }

  // Video Production
  if (path === '/api/production/projects' && method === 'GET') return { projects: s.projects } as T;
  if (path === '/api/production/projects' && method === 'POST') {
    const ratio = (body?.aspectRatio as '16:9' | '9:16' | '1:1') ?? '16:9';
    const dur = Math.max(10, Number(body?.targetDurationSec ?? 60));
    const title = String(body?.title ?? 'Untitled Video');
    const resMap = { '16:9': '1920x1080', '9:16': '1080x1920', '1:1': '1080x1080' };
    const project: VideoProject = {
      id: uid(),
      title,
      description: String(body?.description ?? ''),
      aspectRatio: ratio,
      resolution: resMap[ratio],
      targetDurationSec: dur,
      status: 'draft',
      script: {
        version: 1,
        hook: `Stop overcomplicating ${title}. Here is the clean approach.`,
        body: '1. Define the clear outcome.\n2. Walk through 3 repeatable steps.\n3. Avoid the most common trap.',
        cta: 'Subscribe for practical weekly breakdowns.',
        voiceoverNotes: 'Conversational pace with brief pause after hook.',
        createdAt: now,
      },
      storyboard: [
        { sceneNumber: 1, durationSec: Math.round(dur * 0.2), narration: `Opening hook for "${title}".`, visualPrompt: 'Crisp close-up hook shot', cameraDirection: 'Medium close-up', bRollCue: 'Quick result preview', sfxCue: 'Soft riser', transition: 'crossfade' },
        { sceneNumber: 2, durationSec: Math.round(dur * 0.6), narration: 'Step-by-step core explanation.', visualPrompt: 'Clean annotated demo', cameraDirection: 'Wide / screen capture', bRollCue: 'Highlight callouts', sfxCue: 'Subtle click', transition: 'cut' },
        { sceneNumber: 3, durationSec: Math.round(dur * 0.2), narration: 'Concise recap & next step.', visualPrompt: 'Clean end-card', cameraDirection: 'Medium shot', bRollCue: 'End screen slot', sfxCue: 'Soft chime', transition: 'fade_out' },
      ],
      audioSettings: {
        voiceoverEnabled: true,
        voiceStyle: 'Warm studio narrator',
        musicTrack: 'Minimal Pulse (Ambient)',
        musicVolumeDb: -18,
        sfxEnabled: true,
        subtitlesEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    };
    s.projects.unshift(project);
    s.timelines[project.id] = defaultTimeline(project);
    saveStore(s);
    return { project, timeline: s.timelines[project.id] } as T;
  }

  // Editor & Render
  if (path === '/api/editor/ffmpeg-status') {
    return { available: false, binary: 'ffmpeg', message: 'Standalone Android mode generates FFmpeg commands ready to run on your server or PC.' } as T;
  }
  if (path.startsWith('/api/editor/timelines/') && method === 'GET') {
    const projectId = path.split('/').pop()!;
    let tl = s.timelines[projectId];
    if (!tl) {
      const p = s.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('Project not found');
      tl = defaultTimeline(p);
      s.timelines[projectId] = tl;
      saveStore(s);
    }
    return { timeline: tl, renderJobs: s.renderJobs.filter((j) => j.projectId === projectId) } as T;
  }
  if (path.startsWith('/api/editor/timelines/') && method === 'PUT') {
    const projectId = path.split('/').pop()!;
    const tl = { ...(body as unknown as EditorTimeline), projectId, updatedAt: now };
    s.timelines[projectId] = tl;
    saveStore(s);
    return { timeline: tl } as T;
  }
  if (path === '/api/editor/render' && method === 'POST') {
    const projectId = String(body?.projectId ?? '');
    const preset = String(body?.preset ?? '1080p_h264');
    const tl = s.timelines[projectId];
    if (!tl) throw new Error('Timeline not found');
    const job: RenderJob = {
      id: uid(),
      projectId,
      status: 'ffmpeg_unavailable',
      preset,
      aspectRatio: tl.aspectRatio,
      progress: 0,
      ffmpegCommand: buildFfmpegCmd(tl, preset),
      errorMessage: 'On-device mode prepared the exact FFmpeg command. Run on a server with FFmpeg installed to export MP4.',
      createdAt: now,
    };
    s.renderJobs.unshift(job);
    saveStore(s);
    return { job, ffmpegStatus: { message: job.errorMessage } } as T;
  }

  // YouTube Management (Explicit Approval Gate)
  if (path === '/api/youtube/capabilities') {
    return {
      oauthConfigured: false,
      dataApiV3: {
        available: false,
        features: [
          { name: 'Channel Sync & Metadata', status: 'requires_oauth', note: 'Connect a backend server + Google OAuth 2.0.' },
          { name: 'Approval-Gated Video Upload', status: 'requires_oauth', note: 'Explicit user approval is enforced locally and server-side.' },
          { name: 'Playlists Management', status: 'requires_oauth', note: 'Uses official playlists.list / playlists.insert endpoints.' },
          { name: 'Video Scheduling (publishAt)', status: 'requires_oauth', note: 'Supported for private uploads via publishAt.' },
          { name: 'Community Posts', status: 'unavailable', note: 'Official YouTube Data API v3 has no public Community Posts endpoint.' },
        ],
      },
      analyticsApiV2: { available: false, note: 'Connect Google OAuth 2.0 for real YouTube Analytics data.' },
      dailyQuotaLimit: 10000,
    } as T;
  }
  if (path === '/api/youtube/quota') {
    return { date: now.slice(0, 10), usedUnits: 0, dailyLimit: 10000, remainingUnits: 10000, entries: [] } as T;
  }
  if (path === '/api/youtube/uploads' && method === 'GET') return { uploads: s.uploads } as T;
  if (path === '/api/youtube/uploads/prepare' && method === 'POST') {
    const upload: YouTubeUpload = {
      id: uid(),
      projectId: body?.projectId ? String(body.projectId) : null,
      title: String(body?.title ?? ''),
      description: String(body?.description ?? ''),
      tags: Array.isArray(body?.tags) ? (body.tags as string[]) : [],
      categoryId: String(body?.categoryId ?? '22'),
      privacyStatus: (body?.privacyStatus as 'private' | 'unlisted' | 'public') ?? 'private',
      scheduledPublishAt: body?.scheduledPublishAt ? String(body.scheduledPublishAt) : null,
      approvalStatus: 'pending_review',
      approvedByUserAt: null,
      approvedPayloadHash: null,
      uploadStatus: 'draft',
      youtubeVideoId: null,
      createdAt: now,
    };
    s.uploads.unshift(upload);
    saveStore(s);
    return { upload } as T;
  }
  if (path.endsWith('/approve') && method === 'POST') {
    const id = path.split('/')[4];
    const u = s.uploads.find((x) => x.id === id);
    if (!u) throw new Error('Upload draft not found');
    const hash = await sha256Hex(
      JSON.stringify({ title: u.title, description: u.description, tags: [...u.tags].sort(), privacyStatus: u.privacyStatus, scheduledPublishAt: u.scheduledPublishAt ?? null }),
    );
    u.approvalStatus = 'approved';
    u.approvedByUserAt = now;
    u.approvedPayloadHash = hash;
    saveStore(s);
    return { upload: u } as T;
  }
  if (path.endsWith('/publish') && method === 'POST') {
    const id = path.split('/')[4];
    const u = s.uploads.find((x) => x.id === id);
    if (!u) throw new Error('Upload draft not found');
    if (u.approvalStatus !== 'approved') throw new Error('Upload blocked: explicit user approval required.');
    throw new Error('Approved & SHA-256 locked on device. Connect a backend server with Google OAuth 2.0 in Settings to upload via YouTube Data API v3.');
  }

  // Analytics & Learning History
  if (path === '/api/analytics/summary' && method === 'GET') {
    return {
      connected: false,
      oauthConfigured: false,
      message: 'Standalone offline mode — no mock analytics are shown as real YouTube data. Connect Google OAuth 2.0 via a backend server to load real channel metrics.',
      learningHistory: s.learningHistory,
    } as T;
  }
  if (path === '/api/analytics/learning-history' && method === 'POST') {
    const entry: LearningEntry = {
      id: uid(),
      category: String(body?.category ?? 'hook'),
      observation: String(body?.observation ?? ''),
      hypothesis: String(body?.hypothesis ?? ''),
      recommendedExperiment: String(body?.recommendedExperiment ?? ''),
      confidence: String(body?.confidence ?? 'low'),
      causationDisclaimer: 'Observational pattern only — analytics correlations do not prove causation.',
      createdAt: now,
    };
    s.learningHistory.unshift(entry);
    saveStore(s);
    return { entry } as T;
  }

  throw new Error(`Unsupported offline route: ${method} ${path}`);
}
