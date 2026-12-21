import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  FolderOpen,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Captions,
  Upload,
} from 'lucide-react';
import type {
  ExportConfig,
  RenderProgressEvent,
  StoryProject,
  TransitionType,
  WatermarkPosition,
} from '../shared/types';

interface StageExportProps {
  project: StoryProject;
  isExporting: boolean;
  renderProgress: RenderProgressEvent | null;
  renderLogs: string[];
  exportedVideoUrl?: string;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onPickWatermarkImage: () => Promise<void>;
  onExportVideo: () => Promise<void>;
  onRevealExport: () => Promise<void>;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function StageExport({
  project,
  isExporting,
  renderProgress,
  renderLogs,
  exportedVideoUrl,
  onUpdateProject,
  onPickWatermarkImage,
  onExportVideo,
  onRevealExport,
}: StageExportProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, project.scenes.length - 1));
  const currentScene = project.scenes[safeIdx];

  const totalDuration = project.scenes.reduce(
    (sum, s) => sum + (s.audioDurationSec || s.durationSec || 5),
    0
  );

  const elapsedBeforeCurrent = project.scenes
    .slice(0, safeIdx)
    .reduce((sum, s) => sum + (s.audioDurationSec || s.durationSec || 5), 0);

  useEffect(() => {
    if (!isPlaying || !currentScene) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      return;
    }

    if (audioRef.current && currentScene.audioUrl) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }

    const durMs = Math.max(1500, (currentScene.audioDurationSec || currentScene.durationSec || 5) * 1000);
    timerRef.current = window.setTimeout(() => {
      if (safeIdx < project.scenes.length - 1) {
        setActiveIdx(safeIdx + 1);
      } else {
        setIsPlaying(false);
        setActiveIdx(0);
      }
    }, durMs);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isPlaying, safeIdx, currentScene, project.scenes.length]);

  const updateExport = (patch: Partial<ExportConfig>) => {
    onUpdateProject({ exportConfig: { ...project.exportConfig, ...patch } });
  };

  const arClass =
    project.aspectRatio === '9:16'
      ? 'ar-9-16'
      : project.aspectRatio === '1:1'
        ? 'ar-1-1'
        : 'ar-16-9';

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Timeline Preview & Final MP4 Export</h1>
            <p className="stage-sub">
              Saare clips, voiceover tracks, background music, subtitles aur watermark ko local FFmpeg engine se 1080p / 4K MP4 mein export karo.
            </p>
          </div>
          <div className="stage-actions">
            {project.lastExportPath && (
              <button type="button" className="btn btn-secondary" onClick={onRevealExport}>
                <FolderOpen size={15} />
                <span>Download / Open MP4</span>
              </button>
            )}
            <button
              id="btn-export-final-mp4"
              type="button"
              className="btn btn-primary"
              disabled={isExporting || project.scenes.length === 0}
              onClick={onExportVideo}
            >
              {isExporting ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
              <span>{isExporting ? 'Rendering Final MP4...' : 'Export Final MP4'}</span>
            </button>
          </div>
        </div>

        <div className="split-2-wide">
          {/* LEFT: Live Monitor + Multi-Track Timeline */}
          <div>
            <section className="monitor-stage">
              <div className="monitor-viewport">
                {exportedVideoUrl && !isPlaying ? (
                  <video
                    src={exportedVideoUrl}
                    controls
                    style={{ maxHeight: 336, maxWidth: '92%', borderRadius: 6 }}
                  />
                ) : (
                  <div className={`monitor-frame ${arClass}`}>
                    {currentScene?.videoUrl ? (
                      <video
                        key={currentScene.id}
                        src={currentScene.videoUrl}
                        autoPlay={isPlaying}
                        muted
                        loop
                        playsInline
                      />
                    ) : currentScene?.imageUrl ? (
                      <img src={currentScene.imageUrl} alt={currentScene.title} />
                    ) : (
                      <div
                        style={{
                          padding: project.subtitles.enabled ? '14px 14px 86px' : '18px',
                          textAlign: 'center',
                          color: 'var(--text-secondary)',
                          fontSize: 11.5,
                        }}
                      >
                        <Film size={26} color="#f59e0b" style={{ marginBottom: 6 }} />
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {currentScene ? `Scene ${safeIdx + 1}: ${currentScene.title}` : 'No Scenes'}
                        </div>
                        <div style={{ marginTop: 4, fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {currentScene
                            ? `${currentScene.visualPrompt.slice(0, 52)}...`
                            : 'Generate or import clips in Stage 3'}
                        </div>
                      </div>
                    )}

                    {/* Live Subtitle Overlay Preview */}
                    {project.subtitles.enabled && currentScene?.narration && (
                      <div className={`monitor-subtitle-overlay ${project.subtitles.position}`}>
                        <span
                          className={`sub-preset-${project.subtitles.preset}`}
                          style={{
                            fontSize:
                              project.aspectRatio === '9:16'
                                ? Math.max(11, Math.round(project.subtitles.fontSize * 0.28))
                                : Math.max(13, Math.round(project.subtitles.fontSize * 0.38)),
                          }}
                        >
                          {currentScene.narration}
                        </span>
                      </div>
                    )}

                    {/* Live Watermark Overlay Preview */}
                    {project.exportConfig.watermarkEnabled && project.exportConfig.watermarkText && (
                      <div
                        className={`monitor-watermark ${project.exportConfig.watermarkPosition}`}
                        style={{ opacity: project.exportConfig.watermarkOpacity }}
                      >
                        {project.exportConfig.watermarkText}
                      </div>
                    )}
                  </div>
                )}

                {currentScene?.audioUrl && (
                  <audio ref={audioRef} src={currentScene.audioUrl} style={{ display: 'none' }} />
                )}
              </div>

              <div className="monitor-controls">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={safeIdx <= 0}
                    onClick={() => setActiveIdx(Math.max(0, safeIdx - 1))}
                  >
                    <SkipBack size={13} />
                  </button>
                  <button
                    id="btn-timeline-play"
                    type="button"
                    className="btn btn-primary btn-xs"
                    disabled={project.scenes.length === 0}
                    onClick={() => setIsPlaying((p) => !p)}
                  >
                    {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                    <span>{isPlaying ? 'Pause' : 'Play Sequence'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={safeIdx >= project.scenes.length - 1}
                    onClick={() => setActiveIdx(Math.min(project.scenes.length - 1, safeIdx + 1))}
                  >
                    <SkipForward size={13} />
                  </button>
                </div>

                <div className="timecode">
                  {formatTimecode(elapsedBeforeCurrent)} / {formatTimecode(totalDuration)}
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge badge-neutral">{project.aspectRatio}</span>
                  <span className="badge badge-gold">{project.exportConfig.resolution.toUpperCase()}</span>
                  <span className="badge badge-neutral">{project.exportConfig.fps} FPS</span>
                </div>
              </div>
            </section>

            {/* Multi-Track NLE Timeline */}
            <section className="timeline-panel">
              <div className="panel-header" style={{ marginBottom: 12 }}>
                <h2 className="panel-title">Multi-Track Assembly Timeline</h2>
                <span className="panel-subtitle">Click any scene block to preview</span>
              </div>

              <div className="timeline-track-row">
                <div className="track-label">
                  <Film size={12} color="#f59e0b" /> VIDEO
                </div>
                <div className="track-lane">
                  {project.scenes.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`track-block video ${idx === safeIdx ? 'active' : ''}`}
                      onClick={() => setActiveIdx(idx)}
                      title={`${s.title} (${s.audioDurationSec || s.durationSec}s)`}
                    >
                      #{idx + 1} {s.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="timeline-track-row">
                <div className="track-label">
                  <Mic size={12} color="#38bdf8" /> VOICE
                </div>
                <div className="track-lane">
                  {project.scenes.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      className="track-block audio"
                      style={{ opacity: s.audioPath ? 1 : 0.45 }}
                      onClick={() => setActiveIdx(idx)}
                    >
                      {s.audioPath ? `VO ${idx + 1} (${s.audioDurationSec || s.durationSec}s)` : `Silent #${idx + 1}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="timeline-track-row">
                <div className="track-label">
                  <Captions size={12} color="#10b981" /> SUBS
                </div>
                <div className="track-lane">
                  {project.subtitles.enabled ? (
                    project.scenes.map((s, idx) => (
                      <div key={s.id} className="track-block subs">
                        {s.narration?.slice(0, 22) || `Sub #${idx + 1}`}
                      </div>
                    ))
                  ) : (
                    <div className="track-block bgm" style={{ opacity: 0.5 }}>
                      Subtitles Disabled
                    </div>
                  )}
                </div>
              </div>

              <div className="timeline-track-row">
                <div className="track-label">
                  <Music size={12} color="#a1a8b5" /> BGM
                </div>
                <div className="track-lane">
                  <div className="track-block bgm">
                    {project.audio.bgmPath
                      ? `${project.audio.bgmName || 'Background Track'} (${Math.round(project.audio.bgmVolume * 100)}% vol, auto-loop)`
                      : 'No Background Music Selected (Add in Stage 4)'}
                  </div>
                </div>
              </div>
            </section>

            {/* Render Progress & FFmpeg Console */}
            {(renderProgress || renderLogs.length > 0) && (
              <section className="panel" style={{ marginTop: 16 }}>
                <div className="panel-header" style={{ marginBottom: 10 }}>
                  <h2 className="panel-title">
                    {renderProgress?.stage === 'done' ? (
                      <CheckCircle2 size={16} color="#10b981" />
                    ) : (
                      <Loader2 size={16} color="#f59e0b" className={isExporting ? 'spin' : ''} />
                    )}
                    <span>{renderProgress?.message || 'FFmpeg Render Pipeline'}</span>
                  </h2>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--accent)' }}>
                    {renderProgress?.percent ?? 0}%
                  </span>
                </div>

                <div className="progress-track">
                  <div
                    className={`progress-fill ${renderProgress?.stage === 'done' ? 'ok' : ''}`}
                    style={{ width: `${renderProgress?.percent ?? 0}%` }}
                  />
                </div>

                {renderProgress?.outputPath && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 12,
                      fontFamily: 'var(--font-mono)',
                      color: '#6ee7b7',
                      wordBreak: 'break-all',
                    }}
                  >
                    Saved: {renderProgress.outputPath}
                  </div>
                )}

                {renderLogs.length > 0 && (
                  <div className="log-console">
                    {renderLogs.slice(-12).map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* RIGHT: Export Configuration Panel */}
          <aside className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Export Settings</h2>
              <span className="badge badge-neutral">H.264 / AAC</span>
            </div>

            <div className="field">
              <label className="label" htmlFor="input-export-filename">Output File Name</label>
              <input
                id="input-export-filename"
                className="input mono-input"
                value={project.exportConfig.outputFileName}
                onChange={(e) => updateExport({ outputFileName: e.target.value })}
              />
            </div>

            <div className="field">
              <span className="label">Resolution</span>
              <div className="seg-group">
                {(['720p', '1080p', '4k'] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    className={`seg-btn ${project.exportConfig.resolution === res ? 'active' : ''}`}
                    onClick={() => updateExport({ resolution: res })}
                  >
                    {res.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <span className="label">Frame Rate</span>
                <div className="seg-group">
                  {([24, 30] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      className={`seg-btn ${project.exportConfig.fps === fps ? 'active' : ''}`}
                      onClick={() => updateExport({ fps })}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="label" htmlFor="select-transition">Scene Transition</label>
                <select
                  id="select-transition"
                  className="select"
                  value={project.exportConfig.transition}
                  onChange={(e) => updateExport({ transition: e.target.value as TransitionType })}
                >
                  <option value="crossfade">Crossfade</option>
                  <option value="fade-black">Fade to Black</option>
                  <option value="cut">Hard Cut</option>
                </select>
              </div>
            </div>

            <div className="toggle-row" style={{ marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Export Sidecar .SRT File</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Saves companion caption file alongside MP4
                </div>
              </div>
              <button
                type="button"
                className={`switch ${project.exportConfig.exportSrt ? 'on' : ''}`}
                onClick={() => updateExport({ exportSrt: !project.exportConfig.exportSrt })}
                aria-label="Toggle SRT export"
              />
            </div>

            <div className="toggle-row" style={{ marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Brand Watermark</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Overlay custom text or PNG logo
                </div>
              </div>
              <button
                type="button"
                className={`switch ${project.exportConfig.watermarkEnabled ? 'on' : ''}`}
                onClick={() => updateExport({ watermarkEnabled: !project.exportConfig.watermarkEnabled })}
                aria-label="Toggle watermark"
              />
            </div>

            {project.exportConfig.watermarkEnabled && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  marginBottom: 14,
                }}
              >
                <div className="field">
                  <div className="seg-group">
                    {(['text', 'image'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`seg-btn ${project.exportConfig.watermarkType === t ? 'active' : ''}`}
                        onClick={() => updateExport({ watermarkType: t })}
                      >
                        {t === 'text' ? 'Text Watermark' : 'PNG Logo'}
                      </button>
                    ))}
                  </div>
                </div>

                {project.exportConfig.watermarkType === 'text' ? (
                  <div className="field">
                    <label className="label">Watermark Text</label>
                    <input
                      className="input"
                      value={project.exportConfig.watermarkText}
                      onChange={(e) => updateExport({ watermarkText: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="field">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={onPickWatermarkImage}>
                      <Upload size={13} />
                      <span>
                        {project.exportConfig.watermarkImagePath
                          ? project.exportConfig.watermarkImagePath.split(/[\\/]/).pop()
                          : 'Choose PNG Logo'}
                      </span>
                    </button>
                  </div>
                )}

                <div className="field-row">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label">Corner Position</label>
                    <select
                      className="select"
                      value={project.exportConfig.watermarkPosition}
                      onChange={(e) =>
                        updateExport({ watermarkPosition: e.target.value as WatermarkPosition })
                      }
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                    </select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label">
                      <span>Opacity</span>
                      <span>{Math.round(project.exportConfig.watermarkOpacity * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={Math.round(project.exportConfig.watermarkOpacity * 100)}
                      onChange={(e) => updateExport({ watermarkOpacity: Number(e.target.value) / 100 })}
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px 16px' }}
              disabled={isExporting || project.scenes.length === 0}
              onClick={onExportVideo}
            >
              {isExporting ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
              <span>{isExporting ? 'Exporting Video...' : 'Render & Save Final MP4'}</span>
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
