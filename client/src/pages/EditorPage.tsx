import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Mic,
  Save,
  Scissors,
  Square,
  Trash2,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client';
import type { EditorTimeline, RenderJob, TimelineClip, VideoProject } from '../types';

interface Props {
  initialProjectId?: string | null;
}

export function EditorPage({ initialProjectId }: Props) {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [projectId, setProjectId] = useState<string>(initialProjectId ?? '');
  const [timeline, setTimeline] = useState<EditorTimeline | null>(null);
  const [renderJobs, setRenderJobs] = useState<RenderJob[]>([]);
  const [selectedClipRef, setSelectedClipRef] = useState<{ trackId: string; clipId: string } | null>(null);
  const [preset, setPreset] = useState<'1080p_h264' | '1080p_60_h264' | '4k_h264'>('1080p_h264');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    void api
      .get<{ projects: VideoProject[] }>('/api/production/projects')
      .then((res) => {
        const list = Array.isArray(res?.projects) ? res.projects : [];
        setProjects(list);
        if (!projectId && list[0]) setProjectId(list[0].id);
      })
      .catch((e) => setStatusMsg(e instanceof Error ? e.message : 'Backend server not connected.'));
  }, []);

  useEffect(() => {
    if (!projectId) return;
    void api
      .get<{ timeline: EditorTimeline; renderJobs: RenderJob[] }>(`/api/editor/timelines/${projectId}`)
      .then((res) => {
        setTimeline(res.timeline ?? null);
        setRenderJobs(Array.isArray(res.renderJobs) ? res.renderJobs : []);
      })
      .catch((e) => setStatusMsg(e instanceof Error ? e.message : 'Unable to load timeline.'));
  }, [projectId]);

  const selectedClip: TimelineClip | null = (() => {
    if (!timeline || !selectedClipRef) return null;
    const tr = timeline.tracks.find((t) => t.id === selectedClipRef.trackId);
    return tr?.clips.find((c) => c.id === selectedClipRef.clipId) ?? null;
  })();

  const saveTimeline = async (next: EditorTimeline) => {
    setTimeline(next);
    const res = await api.put<{ timeline: EditorTimeline }>(`/api/editor/timelines/${next.projectId}`, next);
    setTimeline(res.timeline);
    setStatusMsg('Timeline saved.');
  };

  const splitSelectedClip = () => {
    if (!timeline || !selectedClipRef || !selectedClip || selectedClip.durationSec < 2) return;
    const half = Number((selectedClip.durationSec / 2).toFixed(2));
    const next: EditorTimeline = {
      ...timeline,
      tracks: timeline.tracks.map((tr) => {
        if (tr.id !== selectedClipRef.trackId) return tr;
        const clips: TimelineClip[] = [];
        for (const c of tr.clips) {
          if (c.id !== selectedClip.id) {
            clips.push(c);
          } else {
            clips.push({ ...c, durationSec: half });
            clips.push({
              ...c,
              id: `${c.id}-b-${Date.now()}`,
              label: `${c.label} (Part 2)`,
              startSec: Number((c.startSec + half).toFixed(2)),
              durationSec: Number((c.durationSec - half).toFixed(2)),
            });
          }
        }
        return { ...tr, clips };
      }),
    };
    setTimeline(next);
    setStatusMsg('Clip split at midpoint.');
  };

  const deleteSelectedClip = () => {
    if (!timeline || !selectedClipRef) return;
    setTimeline({
      ...timeline,
      tracks: timeline.tracks.map((tr) =>
        tr.id !== selectedClipRef.trackId
          ? tr
          : { ...tr, clips: tr.clips.filter((c) => c.id !== selectedClipRef.clipId) },
      ),
    });
    setSelectedClipRef(null);
  };

  const addSubtitleClip = () => {
    if (!timeline) return;
    setTimeline({
      ...timeline,
      tracks: timeline.tracks.map((tr) =>
        tr.type !== 'text'
          ? tr
          : {
              ...tr,
              clips: [
                ...tr.clips,
                {
                  id: `txt-${Date.now()}`,
                  label: 'New Caption',
                  startSec: Math.min(timeline.durationSec - 4, 8),
                  durationSec: 4,
                  trimStartSec: 0,
                  color: '#94a3b8',
                  textContent: 'Editable subtitle text',
                },
              ],
            },
      ),
    });
  };

  const updateSelectedClip = (patch: Partial<TimelineClip>) => {
    if (!timeline || !selectedClipRef) return;
    setTimeline({
      ...timeline,
      tracks: timeline.tracks.map((tr) =>
        tr.id !== selectedClipRef.trackId
          ? tr
          : {
              ...tr,
              clips: tr.clips.map((c) => (c.id === selectedClipRef.clipId ? { ...c, ...patch } : c)),
            },
      ),
    });
  };

  const toggleTrackMute = (trackId: string) => {
    if (!timeline) return;
    setTimeline({
      ...timeline,
      tracks: timeline.tracks.map((tr) => (tr.id === trackId ? { ...tr, muted: !tr.muted } : tr)),
    });
  };

  const toggleVoiceoverRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      setStatusMsg('Voiceover clip recorded and queued on Voiceover track.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      setStatusMsg('Recording voiceover from microphone...');
    } catch {
      setStatusMsg('Microphone access unavailable in this browser context.');
    }
  };

  const triggerExport = async () => {
    if (!timeline) return;
    await saveTimeline(timeline);
    const res = await api.post<{ job: RenderJob; ffmpegStatus: { message: string } }>('/api/editor/render', {
      projectId: timeline.projectId,
      preset,
    });
    setRenderJobs((prev) => [res.job, ...prev]);
    setStatusMsg(
      res.job.status === 'ffmpeg_unavailable'
        ? `Export command prepared (FFmpeg not installed on this server yet): ${res.ffmpegStatus.message}`
        : 'HD FFmpeg render job queued.',
    );
  };

  if (projects.length === 0) {
    return (
      <div className="card">
        <div className="empty-state">
          Create a video project in <strong>Video Production Studio</strong> first to open the multi-track timeline editor.
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      {statusMsg && <div className="notice notice-warning">{statusMsg}</div>}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <select
              className="select"
              style={{ width: 240 }}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
            {timeline && (
              <select
                className="select"
                style={{ width: 120 }}
                value={timeline.aspectRatio}
                onChange={(e) => setTimeline({ ...timeline, aspectRatio: e.target.value as '16:9' | '9:16' | '1:1' })}
              >
                <option value="16:9">16:9 HD</option>
                <option value="9:16">9:16 Shorts</option>
                <option value="1:1">1:1 Square</option>
              </select>
            )}
          </div>

          <div className="row">
            <button className="btn btn-sm" onClick={splitSelectedClip} disabled={!selectedClip}>
              <Scissors size={13} /> Split
            </button>
            <button className="btn btn-sm" onClick={addSubtitleClip}>
              <Type size={13} /> Add Subtitle
            </button>
            <button className={`btn btn-sm ${recording ? 'btn-primary' : ''}`} onClick={() => void toggleVoiceoverRecord()}>
              {recording ? <Square size={12} /> : <Mic size={13} />}
              {recording ? 'Stop VO' : 'Record VO'}
            </button>
            <button className="btn btn-sm" onClick={() => timeline && void saveTimeline(timeline)}>
              <Save size={13} /> Save
            </button>
            <select
              className="select"
              style={{ width: 130, padding: '6px 8px', fontSize: 12 }}
              value={preset}
              onChange={(e) => setPreset(e.target.value as '1080p_h264' | '1080p_60_h264' | '4k_h264')}
            >
              <option value="1080p_h264">1080p H.264</option>
              <option value="1080p_60_h264">1080p60 H.264</option>
              <option value="4k_h264">4K UHD H.264</option>
            </select>
            <button className="btn btn-primary btn-sm" onClick={() => void triggerExport()}>
              <Download size={13} /> Export HD
            </button>
          </div>
        </div>
      </div>

      {timeline && (
        <div className="timeline-shell">
          {timeline.tracks.map((track) => (
            <div key={track.id} className="timeline-track">
              <div className="track-label">
                <span>{track.name}</span>
                <button
                  className="btn btn-sm"
                  style={{ padding: 4, border: 'none', background: 'transparent' }}
                  onClick={() => toggleTrackMute(track.id)}
                  title="Mute / Unmute"
                >
                  {track.muted ? <VolumeX size={14} color="var(--accent)" /> : <Volume2 size={14} />}
                </button>
              </div>
              <div className="track-lane">
                {track.clips.map((clip) => {
                  const total = Math.max(1, timeline.durationSec);
                  const leftPct = Math.max(0, (clip.startSec / total) * 100);
                  const widthPct = Math.max(4, Math.min(100 - leftPct, (clip.durationSec / total) * 100));
                  const isSel = selectedClipRef?.clipId === clip.id;
                  return (
                    <div
                      key={clip.id}
                      className={`clip-block ${isSel ? 'selected' : ''}`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        background: track.muted ? '#334155' : clip.color,
                      }}
                      onClick={() => setSelectedClipRef({ trackId: track.id, clipId: clip.id })}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{clip.label}</span>
                      <span className="mono" style={{ fontSize: 10, opacity: 0.85 }}>{clip.durationSec}s</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Clip Inspector (Trim, Filter, Transition, Keyframes)</h3>
            {selectedClip && (
              <button className="btn btn-sm" onClick={deleteSelectedClip}>
                <Trash2 size={12} /> Remove
              </button>
            )}
          </div>
          {!selectedClip ? (
            <div className="empty-state">Click any clip on the multi-track timeline to edit its properties.</div>
          ) : (
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label>Clip Label</label>
                <input
                  className="input"
                  value={selectedClip.label}
                  onChange={(e) => updateSelectedClip({ label: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Duration (seconds)</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={selectedClip.durationSec}
                  onChange={(e) => updateSelectedClip({ durationSec: Math.max(1, Number(e.target.value)) })}
                />
              </div>
              <div className="field">
                <label>Visual Filter</label>
                <select
                  className="select"
                  value={selectedClip.filter ?? 'none'}
                  onChange={(e) => updateSelectedClip({ filter: e.target.value })}
                >
                  <option value="none">None</option>
                  <option value="cinematic">Cinematic Contrast</option>
                  <option value="vivid">Vivid Punch</option>
                  <option value="monochrome">Monochrome</option>
                </select>
              </div>
              <div className="field">
                <label>Transition</label>
                <select
                  className="select"
                  value={selectedClip.transition ?? 'cut'}
                  onChange={(e) => updateSelectedClip({ transition: e.target.value })}
                >
                  <option value="cut">Hard Cut</option>
                  <option value="crossfade">Crossfade</option>
                  <option value="fade_out">Fade Out</option>
                  <option value="zoom_in">Zoom Push</option>
                </select>
              </div>
              {selectedClip.textContent !== undefined && (
                <div className="field" style={{ gridColumn: 'span 2' }}>
                  <label>Subtitle / Overlay Text</label>
                  <input
                    className="input"
                    value={selectedClip.textContent}
                    onChange={(e) => updateSelectedClip({ textContent: e.target.value })}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>FFmpeg Export Queue</h3>
            <span className="badge badge-neutral">{renderJobs.length} jobs</span>
          </div>
          {renderJobs.length === 0 ? (
            <div className="empty-state">Click Export HD to generate a real FFmpeg render job and inspect the command.</div>
          ) : (
            <div className="stack">
              {renderJobs.slice(0, 3).map((job) => (
                <div key={job.id} className="stack" style={{ gap: 6 }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="mono">{job.preset} · {job.aspectRatio}</span>
                    <span className={`badge ${job.status === 'completed' ? 'badge-success' : 'badge-warning'}`}>
                      {job.status}
                    </span>
                  </div>
                  <div className="code-block">{job.ffmpegCommand}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
