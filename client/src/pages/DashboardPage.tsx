import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  KeyRound,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import type { HealthResponse, PageKey, VideoProject, YouTubeUpload } from '../types';

interface Props {
  onNavigate: (page: PageKey) => void;
}

export function DashboardPage({ onNavigate }: Props) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ usedUnits: number; dailyLimit: number; remainingUnits: number } | null>(null);
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [uploads, setUploads] = useState<YouTubeUpload[]>([]);
  const [credCount, setCredCount] = useState<number>(0);

  useEffect(() => {
    void Promise.allSettled([
      api
        .get<HealthResponse>('/api/health')
        .then((r) => {
          setHealth(r);
          setApiError(null);
        })
        .catch((err) => {
          setHealth(null);
          setApiError(err instanceof Error ? err.message : 'Backend API unavailable');
        }),
      api
        .get<{ usedUnits: number; dailyLimit: number; remainingUnits: number }>('/api/youtube/quota')
        .then((r) => setQuota(typeof r?.usedUnits === 'number' ? r : null))
        .catch(() => setQuota(null)),
      api
        .get<{ projects: VideoProject[] }>('/api/production/projects')
        .then((r) => setProjects(Array.isArray(r?.projects) ? r.projects : []))
        .catch(() => setProjects([])),
      api
        .get<{ uploads: YouTubeUpload[] }>('/api/youtube/uploads')
        .then((r) => setUploads(Array.isArray(r?.uploads) ? r.uploads : []))
        .catch(() => setUploads([])),
      api
        .get<{ credentials: unknown[] }>('/api/credentials')
        .then((r) => setCredCount(Array.isArray(r?.credentials) ? r.credentials.length : 0))
        .catch(() => setCredCount(0)),
    ]);
  }, []);

  const pendingApprovals = uploads.filter((u) => u.approvalStatus === 'pending_review').length;
  const quotaPct = quota ? Math.min(100, Math.round((quota.usedUnits / Math.max(1, quota.dailyLimit)) * 100)) : 0;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="notice notice-warning">
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Honest Channel State:</strong> YouTube OAuth 2.0 is not yet connected. Connect your channel in{' '}
          <button
            className="btn btn-sm"
            style={{ padding: '2px 8px', marginLeft: 4 }}
            onClick={() => onNavigate('settings')}
          >
            Settings
          </button>{' '}
          to pull real YouTube Analytics API v2 data. Mock metrics are never displayed as real performance.
        </div>
      </div>

      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>YouTube Channel</span>
            <Activity size={15} />
          </div>
          <div className="kpi-value" style={{ fontSize: 20 }}>
            {health?.diagnostics.googleOAuthConfigured ? 'Ready to Link' : 'Not Connected'}
          </div>
          <div className="kpi-meta">Official YouTube Data API v3</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>API Quota Used Today</span>
            <CheckCircle2 size={15} />
          </div>
          <div className="kpi-value">
            {quota ? `${quota.usedUnits.toLocaleString()}` : '0'}
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>
              {' '}/ {quota ? quota.dailyLimit.toLocaleString() : '10,000'}
            </span>
          </div>
          <div className="kpi-meta">{quotaPct}% of daily allocation</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>AI Provider Keys</span>
            <KeyRound size={15} />
          </div>
          <div className="kpi-value">{credCount}</div>
          <div className="kpi-meta">AES-256-GCM encrypted server-side</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Pending Approvals</span>
            <Upload size={15} />
          </div>
          <div className="kpi-value">{pendingApprovals}</div>
          <div className="kpi-meta">No auto-publish permitted</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Quick Launch Workflows</h3>
              <p className="card-sub">Move cleanly from niche idea to approved YouTube upload.</p>
            </div>
          </div>
          <div className="grid-2" style={{ gap: 10 }}>
            <button className="btn" style={{ justifyContent: 'flex-start', padding: 14 }} onClick={() => onNavigate('agents')}>
              <Bot size={18} color="var(--accent)" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>Agent Control Center</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Manager + 8 specialized agents</div>
              </div>
            </button>
            <button className="btn" style={{ justifyContent: 'flex-start', padding: 14 }} onClick={() => onNavigate('planner')}>
              <CalendarDays size={18} color="var(--info)" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>Content Planner</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ideas, series & calendar</div>
              </div>
            </button>
            <button className="btn" style={{ justifyContent: 'flex-start', padding: 14 }} onClick={() => onNavigate('studio')}>
              <Clapperboard size={18} color="var(--warning)" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>Video Production</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Scripts, storyboards & ratios</div>
              </div>
            </button>
            <button className="btn" style={{ justifyContent: 'flex-start', padding: 14 }} onClick={() => onNavigate('publish')}>
              <Upload size={18} color="var(--success)" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 600 }}>Approval Queue</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Review before YouTube upload</div>
              </div>
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>System Diagnostics</h3>
              <p className="card-sub">Live status of backend, database, FFmpeg, and OAuth.</p>
            </div>
            <span className={`badge ${health?.status === 'ok' ? 'badge-success' : health?.status === 'offline_mode' ? 'badge-info' : 'badge-warning'}`}>
              {health?.status === 'ok' ? 'API Online' : health?.status === 'offline_mode' ? 'On-Device Mode' : 'Offline'}
            </span>
          </div>
          {apiError && (
            <div className="notice notice-warning" style={{ marginBottom: 12 }}>
              {apiError}
            </div>
          )}
          <div className="stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13 }}>Storage Engine</span>
              <span className={`badge ${health?.diagnostics?.database?.connected ? 'badge-success' : 'badge-info'}`}>
                {health?.diagnostics?.database?.connected
                  ? 'PostgreSQL'
                  : health?.status === 'offline_mode'
                  ? 'On-Device LocalStorage'
                  : 'Workspace JSON'}
              </span>
            </div>
            <div className="divider" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13 }}>FFmpeg Video Engine</span>
              <span className={`badge ${health?.diagnostics?.ffmpeg?.available ? 'badge-success' : 'badge-warning'}`}>
                {health?.diagnostics?.ffmpeg?.available ? 'Installed' : 'Command Export'}
              </span>
            </div>
            <div className="divider" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13 }}>Google OAuth 2.0</span>
              <span className={`badge ${health?.diagnostics?.googleOAuthConfigured ? 'badge-success' : 'badge-neutral'}`}>
                {health?.diagnostics?.googleOAuthConfigured ? 'Configured' : 'Needs Env Keys'}
              </span>
            </div>
            <div className="divider" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13 }}>Active Video Projects</span>
              <span className="mono">{projects.length}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
