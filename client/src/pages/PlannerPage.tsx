import { useEffect, useState } from 'react';
import { CalendarDays, Plus, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import type { CalendarItem, ChannelProfile, ContentIdea, ContentSeries } from '../types';

export function PlannerPage() {
  const [profile, setProfile] = useState<ChannelProfile | null>(null);
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [series, setSeries] = useState<ContentSeries[]>([]);
  const [calendar, setCalendar] = useState<CalendarItem[]>([]);
  const [niche, setNiche] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customAngle, setCustomAngle] = useState('');
  const [format, setFormat] = useState<'long_form' | 'shorts'>('long_form');
  const [calDate, setCalDate] = useState(() => new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10));
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await api.get<{
        profile: ChannelProfile;
        ideas: ContentIdea[];
        series: ContentSeries[];
        calendar: CalendarItem[];
      }>('/api/planner/overview');
      setProfile(res.profile);
      setNiche(res.profile?.niche || '');
      setIdeas(Array.isArray(res.ideas) ? res.ideas : []);
      setSeries(Array.isArray(res.series) ? res.series : []);
      setCalendar(Array.isArray(res.calendar) ? res.calendar : []);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Backend server not connected.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const generateIdeas = async () => {
    if (!niche.trim()) return;
    await api.post('/api/planner/ideas/generate', { niche: niche.trim(), count: 3, format });
    setMessage(`Generated 3 structured ideas for "${niche.trim()}".`);
    await load();
  };

  const addCustomIdea = async () => {
    if (!customTitle.trim()) return;
    await api.post('/api/planner/ideas', {
      title: customTitle.trim(),
      angle: customAngle.trim(),
      format,
    });
    setCustomTitle('');
    setCustomAngle('');
    setMessage('Custom idea added to your backlog.');
    await load();
  };

  const scheduleIdea = async (idea: ContentIdea) => {
    await api.post('/api/planner/calendar', {
      ideaId: idea.id,
      title: idea.title,
      scheduledDate: calDate,
      format: idea.format,
    });
    setMessage(`Scheduled "${idea.title}" for ${calDate}.`);
    await load();
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      {message && <div className="notice notice-success">{message}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Channel Niche & Idea Generator</h3>
              <p className="card-sub">Tell YouTubePilot AI your niche to generate structured video concepts.</p>
            </div>
          </div>
          <div className="stack">
            <div className="field">
              <label htmlFor="niche-input">Your Channel Niche</label>
              <input
                id="niche-input"
                className="input"
                placeholder="e.g. Mobile Filmmaking, Coding Tutorials, Personal Finance"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
              />
            </div>
            <div className="row">
              <select
                className="select"
                style={{ width: 170 }}
                value={format}
                onChange={(e) => setFormat(e.target.value as 'long_form' | 'shorts')}
              >
                <option value="long_form">Long-form (16:9)</option>
                <option value="shorts">Shorts (9:16)</option>
              </select>
              <button id="generate-ideas-btn" className="btn btn-primary" onClick={() => void generateIdeas()}>
                <Sparkles size={15} />
                Generate Ideas
              </button>
            </div>
            {profile?.niche && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Saved niche: <strong style={{ color: 'var(--text-primary)' }}>{profile.niche}</strong>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Add Custom Video Idea</h3>
              <p className="card-sub">Capture your own ideas alongside AI-generated concepts.</p>
            </div>
          </div>
          <div className="stack">
            <div className="field">
              <label htmlFor="custom-idea-title">Video Title Idea</label>
              <input
                id="custom-idea-title"
                className="input"
                placeholder="e.g. My 2026 Minimalist Desk Tour"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="custom-idea-angle">Unique Angle / Hook</label>
              <input
                id="custom-idea-angle"
                className="input"
                placeholder="Why this matters to your audience"
                value={customAngle}
                onChange={(e) => setCustomAngle(e.target.value)}
              />
            </div>
            <button className="btn" onClick={() => void addCustomIdea()}>
              <Plus size={15} />
              Save Idea
            </button>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Idea Backlog & Series ({series.length} series)</h3>
            <div className="row">
              <label style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Schedule date:</label>
              <input
                type="date"
                className="input"
                style={{ width: 150, padding: '5px 8px' }}
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
              />
            </div>
          </div>
          {ideas.length === 0 ? (
            <div className="empty-state">No video ideas yet. Generate ideas from your niche or add a custom one.</div>
          ) : (
            <div className="stack">
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                  }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong style={{ fontSize: 13.5 }}>{idea.title}</strong>
                    <span className={`badge ${idea.source === 'ai_generated' ? 'badge-info' : 'badge-neutral'}`}>
                      {idea.source === 'ai_generated' ? 'AI' : 'Custom'}
                    </span>
                  </div>
                  {idea.angle && <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-secondary)' }}>{idea.angle}</p>}
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="badge badge-neutral">{idea.format === 'shorts' ? 'Shorts 9:16' : 'Long-form 16:9'}</span>
                    <button className="btn btn-sm" onClick={() => void scheduleIdea(idea)}>
                      <CalendarDays size={12} />
                      Add to Calendar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Content Calendar</h3>
            <span className="badge badge-neutral">{calendar.length} scheduled</span>
          </div>
          {calendar.length === 0 ? (
            <div className="empty-state">Your content calendar is empty. Schedule an idea from the backlog.</div>
          ) : (
            <div className="stack">
              {calendar.map((item) => (
                <div
                  key={item.id}
                  className="row"
                  style={{
                    justifyContent: 'space-between',
                    padding: 12,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{item.title}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {item.scheduledDate} · {item.publishTime ?? '18:00'}
                    </div>
                  </div>
                  <span className="badge badge-warning">{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
