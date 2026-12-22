import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Film,
  FolderOpen,
  FolderSearch,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Scissors,
  Square,
  Terminal,
  Upload,
} from 'lucide-react';
import type { BridgeStatus, EngineLogEntry, FlowProject, FlowShot } from '../shared/types';

interface TabVideoEngineProps {
  project: FlowProject;
  bridgeStatus: BridgeStatus | null;
  logs: EngineLogEntry[];
  isRunning: boolean;
  isPaused: boolean;
  onUpdateProject: (patch: Partial<FlowProject>) => void;
  onRunAllShots: (demoMode?: boolean) => Promise<void>;
  onRunSingleShot: (shotId: string, demoMode?: boolean) => Promise<void>;
  onImportShotClip: (shotId: string) => Promise<void>;
  onChangeFolder: () => Promise<void>;
  onOpenFolder: () => Promise<void>;
  onScanFolder: () => Promise<void>;
  onPauseToggle: () => Promise<void>;
  onStopEngine: () => Promise<void>;
  onOpenEditor: () => void;
}

export function TabVideoEngine({
  project,
  bridgeStatus,
  logs,
  isRunning,
  isPaused,
  onUpdateProject,
  onRunAllShots,
  onRunSingleShot,
  onImportShotClip,
  onChangeFolder,
  onOpenFolder,
  onScanFolder,
  onPauseToggle,
  onStopEngine,
  onOpenEditor,
}: TabVideoEngineProps) {
  const [expandedShotId, setExpandedShotId] = useState<string | null>(null);

  const readyCount = project.shots.filter((s) => Boolean(s.videoPath)).length;
  const pct = project.shots.length > 0 ? Math.round((readyCount / project.shots.length) * 100) : 0;
  const videoLogs = logs.filter((l) => l.scope === 'video' || l.scope === 'bridge');

  const updateShot = (shotId: string, patch: Partial<FlowShot>) => {
    onUpdateProject({
      shots: project.shots.map((s) => (s.id === shotId ? { ...s, ...patch } : s)),
    });
  };

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        {/* Top Command Ribbon matching original Video Generation Engine */}
        <div
          className="panel"
          style={{
            padding: '14px 18px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className={`badge ${bridgeStatus?.extensionConnected ? 'badge-ok' : 'badge-gold'}`}>
              {bridgeStatus?.extensionConnected ? 'Bridge & Chrome Ready' : 'Extension Offline'}
            </span>
            <span className={`badge ${isRunning ? 'badge-ok' : 'badge-neutral'}`}>
              {isRunning ? (isPaused ? 'PAUSED' : 'RUNNING') : 'IDLE'}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
              {readyCount}/{project.shots.length} shots downloaded
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 130, padding: '6px 9px', fontSize: 12 }}
              value={project.exportConfig.downloadQuality}
              onChange={(e) =>
                onUpdateProject({
                  exportConfig: {
                    ...project.exportConfig,
                    downloadQuality: e.target.value as '720p' | '1080p',
                  },
                })
              }
              title="Google Flow download quality"
            >
              <option value="1080p">Flow: 1080p</option>
              <option value="720p">Flow: 720p</option>
            </select>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onChangeFolder}>
              <FolderSearch size={14} />
              <span>Change Folder</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFolder}>
              <FolderOpen size={14} />
              <span>Open Folder</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onScanFolder} title="Auto-link existing MP4 clips from folder">
              <RefreshCw size={14} />
              <span>Scan MP4s</span>
            </button>
            <button
              id="btn-demo-shots"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isRunning || project.shots.length === 0}
              onClick={() => onRunAllShots(true)}
            >
              <Clapperboard size={14} />
              <span>Demo Clips</span>
            </button>
            <button
              id="btn-start-all-shots"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isRunning || project.shots.length === 0}
              onClick={() => onRunAllShots(false)}
            >
              {isRunning ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
              <span>Run All on Google Flow</span>
            </button>
            {isRunning && (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onPauseToggle}>
                  <Pause size={14} />
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={onStopEngine}>
                  <Square size={13} />
                  <span>Stop</span>
                </button>
              </>
            )}
            <button id="btn-merge-shots" type="button" className="btn btn-primary btn-sm" onClick={onOpenEditor}>
              <Scissors size={14} />
              <span>Merge Shots</span>
            </button>
          </div>
        </div>

        {/* Download Folder + Progress Bar */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5, gap: 10 }}>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Story Folder: {project.downloadFolder}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)', flexShrink: 0 }}>
              {pct}% Complete
            </span>
          </div>
          <div className="progress-track">
            <div className={`progress-fill ${pct === 100 ? 'ok' : ''}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Friendly Chrome Offline Hint */}
        {!bridgeStatus?.extensionConnected && (
          <div className="notice-banner">
            <span>
              <strong>Tip:</strong> Google Flow par real clips banane ke liye <strong>Tab 6 (Chrome Connect)</strong> mein extension connect karein — ya neeche <strong>Demo Clips</strong> se FFmpeg merger test kar sakte hain.
            </span>
          </div>
        )}

        {/* Split: Shot Queue (Left) + Live Video Engine Logs (Right) */}
        <div className="engine-split">
          {/* Shot Queue */}
          <section className="panel" style={{ padding: 14 }}>
            <div className="panel-header" style={{ marginBottom: 12 }}>
              <h2 className="panel-title">
                <Film size={15} color="#f59e0b" />
                <span>Story: {project.name} ({project.shots.length} shots)</span>
              </h2>
            </div>

            {project.shots.length === 0 ? (
              <div className="empty-state" style={{ border: 'none', padding: 32 }}>
                <Film size={32} color="#f59e0b" />
                <h3>No Shots Queued</h3>
                <p style={{ fontSize: 13 }}>Tab 1 (Master Prompt & Storyboard) mein Step 2 shots parse & lock karo.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {project.shots.map((shot) => {
                  const expanded = expandedShotId === shot.id;
                  const busy = shot.status === 'running' || shot.status === 'rendering' || shot.status === 'downloading';
                  return (
                    <article
                      key={shot.id}
                      style={{
                        background: 'var(--bg-surface)',
                        border: `1px solid ${busy ? 'var(--accent)' : 'var(--border-subtle)'}`,
                        borderRadius: 10,
                        padding: '11px 13px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <span className="scene-index-tag">{shot.id}</span>
                          <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {shot.title}
                          </strong>
                          {shot.characterNames.map((cn) => (
                            <span key={cn} className="badge badge-info">@{cn}</span>
                          ))}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            disabled={isRunning || busy}
                            onClick={() => onRunSingleShot(shot.id, false)}
                          >
                            {busy ? <Loader2 size={12} className="spin" /> : <Play size={11} />}
                            <span>Generate</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            disabled={busy}
                            onClick={() => onImportShotClip(shot.id)}
                            title="Import local MP4 for this shot"
                          >
                            <Upload size={11} />
                          </button>
                          <span
                            className={`badge ${
                              shot.status === 'ready'
                                ? 'badge-ok'
                                : shot.status === 'error'
                                  ? 'badge-danger'
                                  : busy
                                    ? 'badge-gold'
                                    : 'badge-neutral'
                            }`}
                          >
                            {shot.status === 'ready' ? (
                              <>
                                <CheckCircle2 size={10} /> {shot.actualDurationSec || shot.durationSec}s
                              </>
                            ) : (
                              shot.status
                            )}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setExpandedShotId(expanded ? null : shot.id)}
                          >
                            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>
                        </div>
                      </div>

                      {shot.error && (
                        <div style={{ marginTop: 8, fontSize: 12, color: '#fca5a5', background: 'var(--danger-soft)', padding: '6px 9px', borderRadius: 6 }}>
                          {shot.error}
                        </div>
                      )}

                      {expanded && (
                        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                          <div className="field">
                            <label className="label">Dialogue ({shot.speaker})</label>
                            <input
                              className="input"
                              value={shot.dialogue}
                              onChange={(e) => updateShot(shot.id, { dialogue: e.target.value })}
                            />
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="label">Master Google Flow Prompt (Sent via CDP)</label>
                            <textarea
                              className="textarea mono-input"
                              style={{ minHeight: 90, fontSize: 11.5 }}
                              value={shot.masterPrompt}
                              onChange={(e) => updateShot(shot.id, { masterPrompt: e.target.value })}
                            />
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Live Video Engine Logs */}
          <section className="panel" style={{ padding: 14 }}>
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <h2 className="panel-title">
                <Terminal size={15} color="#10b981" />
                <span>Live Video Engine Logs</span>
              </h2>
              <span className="badge badge-neutral">{videoLogs.length} entries</span>
            </div>

            <div className="log-console" style={{ minHeight: 420, maxHeight: 520, marginTop: 0 }}>
              {videoLogs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>
                  Ready. Open your Google Flow project tab in Chrome, verify "Bridge & Chrome Ready", and click "Run All on Google Flow".
                </div>
              ) : (
                videoLogs.map((l) => (
                  <div
                    key={l.id}
                    style={{
                      marginBottom: 4,
                      color:
                        l.level === 'ok'
                          ? '#6ee7b7'
                          : l.level === 'error'
                            ? '#fca5a5'
                            : l.level === 'warn'
                              ? '#fcd34d'
                              : '#d1d5db',
                    }}
                  >
                    <span style={{ color: '#6b7280' }}>[{l.time}]</span> {l.message}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
