import { useEffect, useState } from 'react';
import { CheckCircle2, Info, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../api/client';
import type { YouTubeUpload } from '../types';

interface ApiCap {
  oauthConfigured: boolean;
  dataApiV3: {
    features: { name: string; status: string; note: string }[];
  };
}

export function PublishPage() {
  const [uploads, setUploads] = useState<YouTubeUpload[]>([]);
  const [caps, setCaps] = useState<ApiCap | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [privacyStatus, setPrivacyStatus] = useState<'private' | 'unlisted' | 'public'>('private');
  const [scheduledPublishAt, setScheduledPublishAt] = useState('');
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    try {
      const [uRes, cRes] = await Promise.all([
        api.get<{ uploads: YouTubeUpload[] }>('/api/youtube/uploads'),
        api.get<ApiCap>('/api/youtube/capabilities'),
      ]);
      setUploads(Array.isArray(uRes?.uploads) ? uRes.uploads : []);
      setCaps(cRes ?? null);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Backend server not connected.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const prepareUpload = async () => {
    if (!title.trim()) return;
    await api.post('/api/youtube/uploads/prepare', {
      title: title.trim(),
      description: description.trim(),
      tags: tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      privacyStatus,
      scheduledPublishAt: scheduledPublishAt || null,
    });
    setTitle('');
    setDescription('');
    setTagsText('');
    setScheduledPublishAt('');
    setFeedback('Draft created in Approval Queue. Explicit review & approval are required before uploading.');
    await load();
  };

  const approveUpload = async (id: string) => {
    await api.post(`/api/youtube/uploads/${id}/approve`, { confirmed: true });
    setFeedback('Upload metadata explicitly approved and SHA-256 locked.');
    await load();
  };

  const publishUpload = async (id: string) => {
    try {
      const res = await api.post<{ message: string }>(`/api/youtube/uploads/${id}/publish`);
      setFeedback(res.message);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Publish blocked');
    }
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="notice notice-success">
        <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Explicit User Approval Required:</strong> No video is ever uploaded or published automatically. The server verifies both your approval timestamp and a SHA-256 metadata hash before calling YouTube Data API v3.
        </div>
      </div>

      {feedback && <div className="notice notice-warning">{feedback}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Prepare YouTube Upload Draft</h3>
          </div>
          <div className="stack">
            <div className="field">
              <label>Video Title (max 100 chars)</label>
              <input className="input" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Clear, honest video title" />
            </div>
            <div className="field">
              <label>Description & Chapters</label>
              <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="0:00 Intro..." />
            </div>
            <div className="field">
              <label>Tags (comma-separated)</label>
              <input className="input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="tutorial, filmmaking, android" />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Visibility</label>
                <select className="select" value={privacyStatus} onChange={(e) => setPrivacyStatus(e.target.value as 'private' | 'unlisted' | 'public')}>
                  <option value="private">Private (Recommended)</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
              </div>
              <div className="field">
                <label>Schedule Publish (Optional)</label>
                <input type="datetime-local" className="input" value={scheduledPublishAt} onChange={(e) => setScheduledPublishAt(e.target.value)} />
              </div>
            </div>
            <button className="btn btn-primary" onClick={() => void prepareUpload()}>
              <Upload size={15} /> Add to Approval Queue
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Official YouTube API Capabilities</h3>
          </div>
          <div className="stack">
            {(caps?.dataApiV3.features ?? []).map((f) => (
              <div key={f.name} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13 }}>{f.name}</strong>
                  <span
                    className={`badge ${
                      f.status === 'supported'
                        ? 'badge-success'
                        : f.status === 'unavailable'
                        ? 'badge-danger'
                        : 'badge-warning'
                    }`}
                  >
                    {f.status.replace('_', ' ')}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{f.note}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Approval Queue ({uploads.length})</h3>
        </div>
        {uploads.length === 0 ? (
          <div className="empty-state">No upload drafts pending review.</div>
        ) : (
          <div className="stack">
            {uploads.map((u) => (
              <div
                key={u.id}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 14,
                }}
              >
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>{u.title}</strong>
                  <span className={`badge ${u.approvalStatus === 'approved' ? 'badge-success' : 'badge-warning'}`}>
                    {u.approvalStatus.replace('_', ' ')}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                  Visibility: <strong>{u.privacyStatus}</strong> · Tags: {u.tags.join(', ') || 'none'}
                  {u.approvedPayloadHash && (
                    <span className="mono" style={{ display: 'block', marginTop: 4, color: 'var(--text-muted)' }}>
                      Approval SHA-256: {u.approvedPayloadHash.slice(0, 18)}…
                    </span>
                  )}
                </div>
                {u.approvalStatus !== 'approved' ? (
                  <div className="row">
                    <label className="row" style={{ fontSize: 12, cursor: 'pointer', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(confirmedIds[u.id])}
                        onChange={(e) => setConfirmedIds((prev) => ({ ...prev, [u.id]: e.target.checked }))}
                      />
                      I reviewed the title, description, tags, and visibility
                    </label>
                    <button
                      className="btn btn-success btn-sm"
                      disabled={!confirmedIds[u.id]}
                      onClick={() => void approveUpload(u.id)}
                    >
                      <CheckCircle2 size={13} /> Explicitly Approve
                    </button>
                  </div>
                ) : (
                  <div className="row">
                    <button className="btn btn-primary btn-sm" onClick={() => void publishUpload(u.id)}>
                      <Upload size={13} /> Execute Upload (videos.insert)
                    </button>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      <Info size={12} style={{ verticalAlign: 'middle' }} /> Requires connected Google OAuth 2.0 session
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
