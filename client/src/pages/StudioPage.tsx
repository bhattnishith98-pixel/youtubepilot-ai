import { useEffect, useState } from 'react';
import { Clapperboard, Film, Mic, Plus, Scissors } from 'lucide-react';
import { api } from '../api/client';
import type { PageKey, VideoProject } from '../types';

interface Props {
  onOpenEditor: (projectId: string) => void;
  onNavigate: (page: PageKey) => void;
}

export function StudioPage({ onOpenEditor }: Props) {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [selected, setSelected] = useState<VideoProject | null>(null);
  const [title, setTitle] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [duration, setDuration] = useState(60);

  const load = async () => {
    try {
      const res = await api.get<{ projects: VideoProject[] }>('/api/production/projects');
      const list = Array.isArray(res?.projects) ? res.projects : [];
      setProjects(list);
      if (!selected && list[0]) setSelected(list[0]);
    } catch {
      setProjects([]);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const createProject = async () => {
    if (!title.trim()) return;
    const res = await api.post<{ project: VideoProject }>('/api/production/projects', {
      title: title.trim(),
      aspectRatio,
      targetDurationSec: Number(duration) || 60,
    });
    setProjects((prev) => [res.project, ...prev]);
    setSelected(res.project);
    setTitle('');
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Create Video Production Project</h3>
            <p className="card-sub">
              Generates a structured script, shot-by-shot storyboard, audio mix preset, and multi-track editor timeline.
            </p>
          </div>
        </div>
        <div className="grid-4" style={{ alignItems: 'end' }}>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label htmlFor="project-title">Project Title</label>
            <input
              id="project-title"
              className="input"
              placeholder="e.g. Smartphone Lighting Setup in 60 Seconds"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="project-ratio">Aspect Ratio</label>
            <select
              id="project-ratio"
              className="select"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
            >
              <option value="16:9">16:9 (1920×1080)</option>
              <option value="9:16">9:16 Shorts (1080×1920)</option>
              <option value="1:1">1:1 Square (1080×1080)</option>
            </select>
          </div>
          <div className="row">
            <input
              type="number"
              min={10}
              max={3600}
              className="input"
              style={{ width: 84 }}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              title="Duration in seconds"
            />
            <button id="create-project-btn" className="btn btn-primary" onClick={() => void createProject()}>
              <Plus size={15} />
              Create
            </button>
          </div>
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="card-header">
            <h3>Projects</h3>
            <span className="badge badge-neutral">{projects.length}</span>
          </div>
          {projects.length === 0 ? (
            <div className="empty-state">Create a project to generate scripts, storyboards, and open the editor.</div>
          ) : (
            <div className="stack">
              {projects.map((p) => (
                <button
                  key={p.id}
                  className="btn"
                  style={{
                    justifyContent: 'space-between',
                    borderColor: selected?.id === p.id ? 'var(--accent)' : undefined,
                  }}
                  onClick={() => setSelected(p)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                  <span className="badge badge-neutral">{p.aspectRatio}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ gridColumn: 'span 2' }}>
          {!selected ? (
            <div className="empty-state">Select a project to inspect script, storyboard, and audio layers.</div>
          ) : (
            <div className="stack" style={{ gap: 16 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{selected.title}</h3>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    {selected.aspectRatio} · {selected.resolution} · {selected.targetDurationSec}s
                  </div>
                </div>
                <button className="btn btn-primary" onClick={() => onOpenEditor(selected.id)}>
                  <Scissors size={15} />
                  Open in Video Editor
                </button>
              </div>

              {selected.script && (
                <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)', padding: 14 }}>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <Clapperboard size={15} color="var(--accent)" />
                    <strong style={{ fontSize: 13 }}>Script (v{selected.script.version})</strong>
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: 13 }}>
                    <strong>Hook:</strong> {selected.script.hook}
                  </p>
                  <pre className="code-block" style={{ margin: '0 0 8px' }}>{selected.script.body}</pre>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    <strong>CTA:</strong> {selected.script.cta}
                  </p>
                </div>
              )}

              <div>
                <div className="row" style={{ marginBottom: 8 }}>
                  <Film size={15} color="var(--info)" />
                  <strong style={{ fontSize: 13 }}>Storyboard Scenes ({selected.storyboard.length})</strong>
                </div>
                <div className="stack">
                  {selected.storyboard.map((s) => (
                    <div
                      key={s.sceneNumber}
                      style={{
                        padding: 12,
                        background: 'var(--bg-base)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong style={{ fontSize: 12.5 }}>Scene {s.sceneNumber} · {s.cameraDirection}</strong>
                        <span className="mono" style={{ color: 'var(--text-muted)' }}>{s.durationSec}s · {s.transition}</span>
                      </div>
                      <div style={{ fontSize: 12.5, marginBottom: 4 }}>{s.narration}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Visual: {s.visualPrompt} · SFX: {s.sfxCue}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="row" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                <Mic size={14} color="var(--warning)" />
                <span>
                  Voiceover: {selected.audioSettings.voiceStyle} · Music: {selected.audioSettings.musicTrack} ({selected.audioSettings.musicVolumeDb}dB) · Subtitles: {selected.audioSettings.subtitlesEnabled ? 'On' : 'Off'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
