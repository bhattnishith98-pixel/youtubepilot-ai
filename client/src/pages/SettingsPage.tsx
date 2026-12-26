import { useEffect, useState } from 'react';
import { KeyRound, Link2, Shield, Trash2 } from 'lucide-react';
import { api, getApiBaseUrl, setApiBaseUrl } from '../api/client';
import type { HealthResponse, MaskedCredential, ProviderMeta } from '../types';

export function SettingsPage() {
  const [providers, setProviders] = useState<ProviderMeta[]>([]);
  const [credentials, setCredentials] = useState<MaskedCredential[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiUrl, setApiUrl] = useState(() => getApiBaseUrl());
  const [provider, setProvider] = useState<ProviderMeta['id']>('openai');
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [defaultModel, setDefaultModel] = useState('gpt-4o-mini');
  const [baseUrl, setBaseUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const [pRes, cRes, hRes] = await Promise.all([
        api.get<{ providers: ProviderMeta[] }>('/api/credentials/providers'),
        api.get<{ credentials: MaskedCredential[] }>('/api/credentials'),
        api.get<HealthResponse>('/api/health'),
      ]);
      setProviders(Array.isArray(pRes?.providers) ? pRes.providers : []);
      setCredentials(Array.isArray(cRes?.credentials) ? cRes.credentials : []);
      setHealth(hRes);
    } catch (e) {
      setHealth(null);
      setStatusMsg(e instanceof Error ? e.message : 'Backend server not connected.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveBackendUrl = async () => {
    setApiBaseUrl(apiUrl);
    setStatusMsg('Saved backend URL. Checking connection...');
    await load();
  };

  const currentProvider = providers.find((p) => p.id === provider);

  const saveKey = async () => {
    if (!label.trim() || !apiKey.trim()) return;
    await api.post('/api/credentials', {
      provider,
      label: label.trim(),
      apiKey: apiKey.trim(),
      defaultModel: defaultModel.trim() || 'default',
      baseUrl: baseUrl.trim(),
    });
    setLabel('');
    setApiKey('');
    setBaseUrl('');
    setStatusMsg('API key encrypted with AES-256-GCM and stored server-side only.');
    await load();
  };

  const deleteKey = async (id: string) => {
    await api.del(`/api/credentials/${id}`);
    setStatusMsg('Credential removed.');
    await load();
  };

  const connectGoogle = async () => {
    const res = await api.get<{ configured: boolean; url: string | null; message?: string }>('/api/auth/google/url');
    if (res.configured && res.url) {
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } else {
      setStatusMsg(res.message ?? 'Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.');
    }
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      {statusMsg && <div className="notice notice-warning">{statusMsg}</div>}

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Backend API Server URL (Optional)</h3>
            <p className="card-sub">Leave empty to run all tools on-device with local storage.</p>
          </div>
          <span className={`badge ${health?.status === 'ok' ? 'badge-success' : 'badge-info'}`}>
            {health?.status === 'ok' ? 'Connected' : 'On-Device Mode'}
          </span>
        </div>
        <div className="row">
          <input
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="https://your-backend.example.com"
          />
          <button className="btn btn-primary" onClick={() => void saveBackendUrl()}>
            Save & Test
          </button>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Google OAuth 2.0 & YouTube Connection</h3>
              <p className="card-sub">Uses official YouTube Data API v3 & Analytics API v2 scopes.</p>
            </div>
            <span className={`badge ${health?.diagnostics.googleOAuthConfigured ? 'badge-success' : 'badge-warning'}`}>
              {health?.diagnostics.googleOAuthConfigured ? 'Configured' : 'Needs Env Setup'}
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 0 }}>
            Set <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, and <code>GOOGLE_REDIRECT_URI</code> in{' '}
            <code>server/.env</code>. OAuth tokens are encrypted at rest and never sent to the Android frontend.
          </p>
          <button className="btn btn-primary" onClick={() => void connectGoogle()}>
            <Link2 size={15} /> Connect YouTube Channel
          </button>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Add Encrypted AI Provider Key</h3>
              <p className="card-sub">Bring your own key. Never exposed in frontend bundles.</p>
            </div>
            <Shield size={17} color="var(--success)" />
          </div>
          <div className="stack">
            <div className="grid-2">
              <div className="field">
                <label>Provider</label>
                <select
                  className="select"
                  value={provider}
                  onChange={(e) => {
                    const nextId = e.target.value as ProviderMeta['id'];
                    setProvider(nextId);
                    const meta = providers.find((p) => p.id === nextId);
                    if (meta?.models[0]) setDefaultModel(meta.models[0]);
                  }}
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Default Model</label>
                <select className="select" value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)}>
                  {(currentProvider?.models ?? ['default']).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label>Label</label>
              <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Studio Primary Key" />
            </div>
            <div className="field">
              <label>API Key (encrypted on server)</label>
              <input type="password" className="input" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." />
            </div>
            {provider === 'custom' && (
              <div className="field">
                <label>Custom OpenAI-Compatible Base URL</label>
                <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" />
              </div>
            )}
            <button className="btn btn-primary" onClick={() => void saveKey()}>
              <KeyRound size={15} /> Save Encrypted Key
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Stored AI Credentials (Masked)</h3>
          <span className="badge badge-neutral">{credentials.length} active</span>
        </div>
        {credentials.length === 0 ? (
          <div className="empty-state">No AI provider API keys saved yet.</div>
        ) : (
          <div className="stack">
            {credentials.map((c) => (
              <div
                key={c.id}
                className="row"
                style={{
                  justifyContent: 'space-between',
                  padding: 12,
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                }}
              >
                <div>
                  <strong style={{ fontSize: 13 }}>{c.label}</strong>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {c.provider} · {c.defaultModel} · {c.keyHint}
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => void deleteKey(c.id)}>
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
