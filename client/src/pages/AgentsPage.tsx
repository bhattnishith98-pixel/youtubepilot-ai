import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Play, Power, Sparkles, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { AgentConfig, AgentRole, AgentRun, MaskedCredential } from '../types';

const ROLE_LABELS: Record<AgentRole, string> = {
  manager: 'Manager Agent',
  research: 'Research Agent',
  script_writer: 'Script Writer',
  video_director: 'Video Director',
  video_editor: 'Video Editor',
  thumbnail_designer: 'Thumbnail Designer',
  seo: 'SEO Agent',
  analytics: 'Analytics Agent',
  quality_checker: 'Quality Checker',
};

export function AgentsPage() {
  const [configs, setConfigs] = useState<AgentConfig[]>([]);
  const [credentials, setCredentials] = useState<MaskedCredential[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [workflowType, setWorkflowType] = useState<AgentRun['workflowType']>('full_video_pipeline');
  const [objective, setObjective] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(null);

  const loadAll = async () => {
    try {
      const [cfgRes, credRes, runRes] = await Promise.all([
        api.get<{ configs: AgentConfig[] }>('/api/agents/configs'),
        api.get<{ credentials: MaskedCredential[] }>('/api/credentials'),
        api.get<{ runs: AgentRun[] }>('/api/agents/runs'),
      ]);
      setConfigs(Array.isArray(cfgRes?.configs) ? cfgRes.configs : []);
      setCredentials(Array.isArray(credRes?.credentials) ? credRes.credentials : []);
      const runList = Array.isArray(runRes?.runs) ? runRes.runs : [];
      setRuns(runList);
      if (!selectedRun && runList[0]) setSelectedRun(runList[0]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backend server not connected.');
    }
  };

  useEffect(() => {
    void loadAll().catch((e) => setError(e.message));
  }, []);

  const toggleAgent = async (cfg: AgentConfig) => {
    const updated = await api.put<{ config: AgentConfig }>(`/api/agents/configs/${cfg.agentRole}`, {
      isEnabled: !cfg.isEnabled,
    });
    setConfigs((prev) => prev.map((c) => (c.agentRole === cfg.agentRole ? updated.config : c)));
  };

  const assignCredential = async (role: AgentRole, credentialId: string) => {
    const updated = await api.put<{ config: AgentConfig }>(`/api/agents/configs/${role}`, {
      credentialId: credentialId || null,
    });
    setConfigs((prev) => prev.map((c) => (c.agentRole === role ? updated.config : c)));
  };

  const startRun = async () => {
    if (!objective.trim()) {
      setError('Enter a clear video or workflow objective first.');
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await api.post<{ run: AgentRun }>('/api/agents/runs', {
        workflowType,
        objective: objective.trim(),
        aspectRatio,
      });
      setRuns((prev) => [res.run, ...prev]);
      setSelectedRun(res.run);
      setObjective('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Run failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h3>AI Agent Control Center — Manager Orchestrator</h3>
            <p className="card-sub">
              {credentials.length > 0
                ? `${credentials.length} encrypted AI key(s) ready. Live LLM calls execute on the backend.`
                : 'No API key added yet — runs generate structured planning blueprints until you add a key in Settings.'}
            </p>
          </div>
          <span className={`badge ${credentials.length > 0 ? 'badge-success' : 'badge-warning'}`}>
            {credentials.length > 0 ? 'Live LLM Ready' : 'Blueprint Mode'}
          </span>
        </div>

        {error && <div className="notice notice-danger" style={{ marginBottom: 12 }}>{error}</div>}

        <div className="grid-3" style={{ marginBottom: 12 }}>
          <div className="field">
            <label htmlFor="workflow-type">Pipeline Workflow</label>
            <select
              id="workflow-type"
              className="select"
              value={workflowType}
              onChange={(e) => setWorkflowType(e.target.value as AgentRun['workflowType'])}
            >
              <option value="full_video_pipeline">Full Video Pipeline (7 Agents)</option>
              <option value="content_plan">Content Plan (Research + SEO + QC)</option>
              <option value="seo_pack">SEO & Thumbnail Pack</option>
              <option value="analytics_review">Analytics Review</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="agent-ratio">Target Aspect Ratio</label>
            <select
              id="agent-ratio"
              className="select"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
            >
              <option value="16:9">16:9 — Landscape YouTube</option>
              <option value="9:16">9:16 — YouTube Shorts</option>
              <option value="1:1">1:1 — Square Social</option>
            </select>
          </div>
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <button id="run-agents-btn" className="btn btn-primary" disabled={running} onClick={startRun}>
              {running ? <Sparkles size={15} /> : <Play size={15} />}
              {running ? 'Orchestrating Agents...' : 'Run Manager Agent'}
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="agent-objective">Video / Channel Objective</label>
          <input
            id="agent-objective"
            className="input"
            placeholder="e.g. Build a 5-minute guide on filming clean smartphone tutorials at home"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
          />
        </div>
      </div>

      <div className="grid-3">
        {configs.map((cfg) => (
          <div key={cfg.agentRole} className="card" style={{ padding: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <Bot size={16} color={cfg.isEnabled ? 'var(--accent)' : 'var(--text-muted)'} />
                <strong style={{ fontSize: 13.5 }}>{ROLE_LABELS[cfg.agentRole]}</strong>
              </div>
              <button
                className={`btn btn-sm ${cfg.isEnabled ? 'btn-success' : ''}`}
                onClick={() => void toggleAgent(cfg)}
                title="Toggle agent"
              >
                <Power size={12} />
                {cfg.isEnabled ? 'On' : 'Off'}
              </button>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              {cfg.systemInstructions}
            </p>
            <div className="field">
              <label>Provider Key Assignment</label>
              <select
                className="select"
                style={{ padding: '6px 8px', fontSize: 12 }}
                value={cfg.credentialId ?? ''}
                onChange={(e) => void assignCredential(cfg.agentRole, e.target.value)}
              >
                <option value="">Use default active key</option>
                {credentials.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.provider} / {c.defaultModel})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Execution History</h3>
            <span className="badge badge-neutral">{runs.length} runs</span>
          </div>
          {runs.length === 0 ? (
            <div className="empty-state">No agent runs yet. Launch your first pipeline above.</div>
          ) : (
            <div className="stack">
              {runs.map((r) => (
                <button
                  key={r.id}
                  className="btn"
                  style={{
                    justifyContent: 'space-between',
                    width: '100%',
                    borderColor: selectedRun?.id === r.id ? 'var(--accent)' : undefined,
                  }}
                  onClick={() => setSelectedRun(r)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.objective}
                  </span>
                  <span className={`badge ${r.status === 'completed' ? 'badge-success' : 'badge-danger'}`}>
                    {r.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Agent Trace Output</h3>
            {selectedRun?.finalSummary?.mode && (
              <span className="badge badge-info">{selectedRun.finalSummary.mode}</span>
            )}
          </div>
          {!selectedRun ? (
            <div className="empty-state">Select a run to inspect every specialized agent output.</div>
          ) : (
            <div className="stack">
              {selectedRun.steps.map((s) => (
                <div key={`${s.agentRole}-${s.sequenceOrder}`} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <div className="row" style={{ gap: 6 }}>
                      {s.status === 'completed' ? (
                        <CheckCircle2 size={14} color="var(--success)" />
                      ) : (
                        <XCircle size={14} color="var(--warning)" />
                      )}
                      <strong style={{ fontSize: 12.5 }}>{ROLE_LABELS[s.agentRole]}</strong>
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {s.providerUsed}/{s.modelUsed}
                    </span>
                  </div>
                  <div className="code-block">
                    {JSON.stringify(s.outputPayload ?? { error: s.errorMessage }, null, 2)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
