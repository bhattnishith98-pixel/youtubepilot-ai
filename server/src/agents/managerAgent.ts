import { callAiProvider } from '../services/aiProvider.js';
import {
  loadState,
  newId,
  saveState,
  type AgentRole,
  type AgentRunRecord,
  type AgentRunStepRecord,
  type AppState,
  type StoredCredential,
} from '../services/stateStore.js';
import { logger } from '../utils/logger.js';

const WORKFLOW_PIPELINES: Record<AgentRunRecord['workflowType'], AgentRole[]> = {
  full_video_pipeline: [
    'research',
    'script_writer',
    'video_director',
    'video_editor',
    'thumbnail_designer',
    'seo',
    'quality_checker',
  ],
  content_plan: ['research', 'seo', 'quality_checker'],
  analytics_review: ['analytics', 'research', 'quality_checker'],
  seo_pack: ['research', 'thumbnail_designer', 'seo', 'quality_checker'],
  custom: ['manager'],
};

function resolveCredential(
  state: AppState,
  agentRole: AgentRole,
): { credential: StoredCredential | null; model: string } {
  const cfg = state.agentConfigs.find((c) => c.agentRole === agentRole);
  const credential =
    (cfg?.credentialId ? state.credentials.find((c) => c.id === cfg.credentialId && c.isActive) : null) ??
    state.credentials.find((c) => c.isActive) ??
    null;

  const model = cfg?.modelOverride || credential?.defaultModel || 'unconfigured';
  return { credential, model };
}

function buildStructuredBlueprint(
  role: AgentRole,
  objective: string,
  niche: string,
  aspectRatio: string,
): Record<string, unknown> {
  const nicheLabel = niche || 'general creator niche';
  switch (role) {
    case 'research':
      return {
        mode: 'local_blueprint',
        note: 'No active AI API key configured — generated a structured planning template. Add your API key in Settings for live LLM output.',
        angles: [
          `Beginner-friendly breakdown of: ${objective}`,
          `Common mistakes viewers make in ${nicheLabel}`,
          `Side-by-side practical walkthrough with measurable checkpoints`,
        ],
        audienceQuestions: [
          'What is the fastest reliable way to start?',
          'Which mistake wastes the most time?',
          'What tools or workflow actually matter?',
        ],
      };
    case 'script_writer':
      return {
        mode: 'local_blueprint',
        hook: `Most creators approach "${objective}" backwards — here is the cleaner 3-step structure you can apply today.`,
        sections: [
          { title: 'Hook & Promise', timecode: '0:00–0:15', focus: 'State the outcome clearly without filler.' },
          { title: 'Context & Setup', timecode: '0:15–0:45', focus: 'Clarify who this is for and what to expect.' },
          { title: 'Core Value Steps', timecode: '0:45–4:00', focus: 'Deliver 3 concrete takeaways with visual examples.' },
          { title: 'Recap & CTA', timecode: '4:00–4:30', focus: 'Invite viewers to watch the next logical video.' },
        ],
      };
    case 'video_director':
      return {
        mode: 'local_blueprint',
        aspectRatio,
        scenes: [
          { sceneNumber: 1, durationSec: 8, camera: 'Medium close-up', visual: 'Opening hook with clean motion title' },
          { sceneNumber: 2, durationSec: 12, camera: 'Screen capture / B-roll', visual: 'Show the problem clearly on screen' },
          { sceneNumber: 3, durationSec: 20, camera: 'Split layout', visual: 'Walk through Step 1–3 with highlight callouts' },
          { sceneNumber: 4, durationSec: 10, camera: 'Medium close-up', visual: 'Summary card + end-screen slot' },
        ],
      };
    case 'video_editor':
      return {
        mode: 'local_blueprint',
        edl: [
          'Keep opening cuts tight (every 2–4s during first 15s)',
          'Duck background music to -18dB during voiceover',
          'Add burned-in subtitles for high mobile readability',
          'Place subtle whoosh/pop SFX on key chapter transitions',
        ],
      };
    case 'thumbnail_designer':
      return {
        mode: 'local_blueprint',
        concepts: [
          { title: 'Before / After Contrast', overlayText: 'STOP DOING THIS', focalPoint: 'Clear side-by-side result' },
          { title: 'Minimal Authority', overlayText: '3 STEPS', focalPoint: 'Expressive subject + clean background' },
          { title: 'Curiosity Gap', overlayText: 'THE REAL FIX', focalPoint: 'Single dominant visual object' },
        ],
      };
    case 'seo':
      return {
        mode: 'local_blueprint',
        titleCandidates: [
          `${objective} (Practical Guide)`,
          `How to Master ${objective} Without Wasting Time`,
          `${objective}: What Actually Works`,
        ],
        descriptionOutline: [
          '2-line summary including primary topic naturally',
          'Chapter timestamps',
          'Resource links and disclosure',
        ],
        tags: [nicheLabel, objective.slice(0, 30), 'youtube guide', 'workflow'],
      };
    case 'analytics':
      return {
        mode: 'local_blueprint',
        status: 'awaiting_verified_youtube_data',
        message: 'Connect a YouTube channel via Google OAuth 2.0 to analyze real views, impressions, CTR, watch time, and retention.',
        causationDisclaimer: 'Observational pattern only — analytics correlations do not prove causation.',
      };
    case 'quality_checker':
      return {
        mode: 'local_blueprint',
        checklist: [
          { item: 'No misleading clickbait or invented stats', passed: true },
          { item: 'Explicit user approval required before upload', passed: true },
          { item: 'Aspect ratio framing matches target format', passed: true },
          { item: 'Live AI API key review pending', passed: false },
        ],
      };
    default:
      return {
        mode: 'local_blueprint',
        summary: `Manager coordinated workflow for "${objective}".`,
      };
  }
}

export interface StartAgentRunInput {
  workflowType: AgentRunRecord['workflowType'];
  objective: string;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  selectedAgents?: AgentRole[];
}

export async function runManagerOrchestration(input: StartAgentRunInput): Promise<AgentRunRecord> {
  const state = await loadState();
  const roles =
    input.selectedAgents && input.selectedAgents.length > 0
      ? input.selectedAgents
      : WORKFLOW_PIPELINES[input.workflowType] ?? WORKFLOW_PIPELINES.full_video_pipeline;

  const run: AgentRunRecord = {
    id: newId(),
    workflowType: input.workflowType,
    objective: input.objective,
    status: 'running',
    steps: [],
    createdAt: new Date().toISOString(),
  };

  state.agentRuns.unshift(run);
  await saveState(state);

  const accumulatedContext: Record<string, unknown> = {
    objective: input.objective,
    niche: state.channelProfile.niche,
    audience: state.channelProfile.targetAudience,
    aspectRatio: input.aspectRatio ?? '16:9',
  };

  let sequence = 1;
  let usedLiveLlm = false;

  for (const role of roles) {
    const cfg = state.agentConfigs.find((c) => c.agentRole === role);
    if (cfg && !cfg.isEnabled) {
      run.steps.push({
        agentRole: role,
        sequenceOrder: sequence++,
        providerUsed: 'disabled',
        modelUsed: 'disabled',
        status: 'skipped',
        inputPayload: { objective: input.objective },
        outputPayload: { reason: 'Agent disabled in AI Agent Control Center' },
        durationMs: 0,
        completedAt: new Date().toISOString(),
      });
      continue;
    }

    const start = Date.now();
    const { credential, model } = resolveCredential(state, role);
    const step: AgentRunStepRecord = {
      agentRole: role,
      sequenceOrder: sequence++,
      providerUsed: credential ? credential.provider : 'blueprint',
      modelUsed: credential ? model : 'local_blueprint',
      status: 'running',
      inputPayload: { objective: input.objective, aspectRatio: input.aspectRatio ?? '16:9' },
    };

    try {
      if (credential) {
        const systemPrompt = `${cfg?.systemInstructions ?? `You are the ${role} agent for YouTubePilot AI.`}
Return concise, structured, actionable output. Never invent analytics metrics or claim correlation proves causation.`;
        const userPrompt = `Objective: ${input.objective}
Channel niche: ${state.channelProfile.niche || 'Not yet specified'}
Target audience: ${state.channelProfile.targetAudience || 'Not yet specified'}
Aspect ratio: ${input.aspectRatio ?? '16:9'}
Prior context: ${JSON.stringify(accumulatedContext).slice(0, 2200)}`;

        const res = await callAiProvider({
          credential,
          model,
          systemPrompt,
          userPrompt,
        });
        usedLiveLlm = true;
        step.providerUsed = res.provider;
        step.modelUsed = res.model;
        step.outputPayload = { text: res.text, mode: 'live_llm' };
        accumulatedContext[role] = res.text.slice(0, 600);
      } else {
        const blueprint = buildStructuredBlueprint(
          role,
          input.objective,
          state.channelProfile.niche,
          input.aspectRatio ?? '16:9',
        );
        step.outputPayload = blueprint;
        accumulatedContext[role] = blueprint;
      }

      step.status = 'completed';
    } catch (err) {
      logger.warn('Agent step failed', { role, error: err instanceof Error ? err.message : String(err) });
      step.status = 'failed';
      step.errorMessage = err instanceof Error ? err.message : 'Agent execution error';
    } finally {
      step.durationMs = Date.now() - start;
      step.completedAt = new Date().toISOString();
      run.steps.push(step);
    }
  }

  const failedCount = run.steps.filter((s) => s.status === 'failed').length;
  run.status = failedCount === run.steps.length && run.steps.length > 0 ? 'failed' : 'completed';
  run.completedAt = new Date().toISOString();
  run.finalSummary = {
    mode: usedLiveLlm ? 'live_llm' : 'local_blueprint',
    totalSteps: run.steps.length,
    completedSteps: run.steps.filter((s) => s.status === 'completed').length,
    failedSteps: failedCount,
    note: usedLiveLlm
      ? 'Manager Agent coordinated your configured AI provider across specialized agents.'
      : 'Completed using structured planning blueprints. Add an AI provider API key in Settings to enable live LLM generation.',
  };

  await saveState(state);
  return run;
}
