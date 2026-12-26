import { useEffect, useState } from 'react';
import { BarChart3, Brain, Info, Plus } from 'lucide-react';
import { api } from '../api/client';
import type { LearningEntry } from '../types';

export function AnalyticsPage() {
  const [message, setMessage] = useState('');
  const [learningHistory, setLearningHistory] = useState<LearningEntry[]>([]);
  const [category, setCategory] = useState('hook');
  const [observation, setObservation] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [experiment, setExperiment] = useState('');

  const load = async () => {
    try {
      const res = await api.get<{ message: string; learningHistory: LearningEntry[] }>('/api/analytics/summary');
      setMessage(res.message ?? '');
      setLearningHistory(Array.isArray(res.learningHistory) ? res.learningHistory : []);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Backend server not connected.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const addLearning = async () => {
    if (!observation.trim() || !hypothesis.trim() || !experiment.trim()) return;
    await api.post('/api/analytics/learning-history', {
      category,
      observation: observation.trim(),
      hypothesis: hypothesis.trim(),
      recommendedExperiment: experiment.trim(),
      confidence: 'low',
    });
    setObservation('');
    setHypothesis('');
    setExperiment('');
    await load();
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="notice notice-warning">
        <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Real Data Policy:</strong> {message || 'Connect Google OAuth 2.0 to load real YouTube Analytics API v2 data. Mock numbers are never displayed as real performance.'}
        </div>
      </div>

      <div className="grid-4">
        {['Views', 'Impressions CTR', 'Watch Time (hrs)', 'Avg View Duration'].map((label) => (
          <div key={label} className="kpi-card">
            <div className="kpi-label">
              <span>{label}</span>
              <BarChart3 size={14} />
            </div>
            <div className="kpi-value" style={{ color: 'var(--text-muted)' }}>—</div>
            <div className="kpi-meta">Awaiting YouTube OAuth connection</div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Self-Improving AI — Log Channel Learning</h3>
              <p className="card-sub">Every note carries an explicit correlation ≠ causation disclaimer.</p>
            </div>
            <Brain size={18} color="var(--accent)" />
          </div>
          <div className="stack">
            <div className="field">
              <label>Pattern Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="hook">Opening Hook (0–15s)</option>
                <option value="pacing">Pacing & Cuts</option>
                <option value="thumbnail">Thumbnail Visuals</option>
                <option value="title_ctr">Title / CTR</option>
                <option value="retention">Retention Drop</option>
                <option value="format">Long-form vs Shorts</option>
              </select>
            </div>
            <div className="field">
              <label>Observation (what happened)</label>
              <input className="input" value={observation} onChange={(e) => setObservation(e.target.value)} placeholder="e.g. Videos with direct result preview had steadier first 30s" />
            </div>
            <div className="field">
              <label>Hypothesis (possible reason, not proven causation)</label>
              <input className="input" value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} placeholder="e.g. Viewers may confirm value faster" />
            </div>
            <div className="field">
              <label>Next Experiment to Test</label>
              <input className="input" value={experiment} onChange={(e) => setExperiment(e.target.value)} placeholder="e.g. Show end result in first 5s on next 3 uploads" />
            </div>
            <button className="btn btn-primary" onClick={() => void addLearning()}>
              <Plus size={15} /> Save Learning Record
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Channel Learning History</h3>
            <span className="badge badge-neutral">{learningHistory.length} entries</span>
          </div>
          {learningHistory.length === 0 ? (
            <div className="empty-state">No learning entries logged yet. Track hypotheses across uploads here.</div>
          ) : (
            <div className="stack">
              {learningHistory.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                  }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="badge badge-info">{item.category}</span>
                    <span className="badge badge-neutral">confidence: {item.confidence}</span>
                  </div>
                  <div style={{ fontSize: 13, marginBottom: 4 }}><strong>Observation:</strong> {item.observation}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 4 }}><strong>Hypothesis:</strong> {item.hypothesis}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-primary)', marginBottom: 6 }}><strong>Experiment:</strong> {item.recommendedExperiment}</div>
                  <div style={{ fontSize: 11, color: 'var(--warning)' }}>{item.causationDisclaimer}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
