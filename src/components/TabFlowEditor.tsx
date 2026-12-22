import { useEffect, useRef, useState } from 'react';
import {
  Captions,
  CheckCircle2,
  Download,
  Film,
  FolderOpen,
  Loader2,
  Music,
  Pause,
  Play,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AspectRatio,
  EditorAudioConfig,
  EditorSubtitleConfig,
  ExportConfig,
  FlowProject,
  RenderProgressEvent,
  SubtitleStylePreset,
  TransitionType,
  WatermarkConfig,
  WatermarkMotion,
  WatermarkPosition,
} from '../shared/types';

interface TabFlowEditorProps {
  project: FlowProject;
  isExporting: boolean;
  renderProgress: RenderProgressEvent | null;
  exportedVideoUrl?: string;
  onUpdateProject: (patch: Partial<FlowProject>) => void;
  onUploadBgm: () => Promise<void>;
  onUploadWatermarkImage: () => Promise<void>;
  onImportShotClip: (shotId: string) => Promise<void>;
  onExportVideo: () => Promise<void>;
  onOpenExport: () => Promise<void>;
}

function fmtTc(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `00:${mm}:${ss}`;
}

export function TabFlowEditor({
  project,
  isExporting,
  renderProgress,
  exportedVideoUrl,
  onUpdateProject,
  onUploadBgm,
  onUploadWatermarkImage,
  onImportShotClip,
  onExportVideo,
  onOpenExport,
}: TabFlowEditorProps) {
  const [subMode, setSubMode] = useState<'timeline' | 'watermark'>('timeline');
  const [search, setSearch] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, project.shots.length - 1));
  const currentShot = project.shots[safeIdx];

  const totalDur = project.shots.reduce((sum, s) => sum + (s.actualDurationSec || s.durationSec || 10), 0);
  const elapsedBefore = project.shots
    .slice(0, safeIdx)
    .reduce((sum, s) => sum + (s.actualDurationSec || s.durationSec || 10), 0);

  useEffect(() => {
    if (!isPlaying || !currentShot) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      return;
    }
    const ms = Math.max(1500, (currentShot.actualDurationSec || currentShot.durationSec || 10) * 1000);
    timerRef.current = window.setTimeout(() => {
      if (safeIdx < project.shots.length - 1) setActiveIdx(safeIdx + 1);
      else {
        setIsPlaying(false);
        setActiveIdx(0);
      }
    }, ms);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isPlaying, safeIdx, currentShot, project.shots.length]);

  const updateAudio = (p: Partial<EditorAudioConfig>) =>
    onUpdateProject({ audio: { ...project.audio, ...p } });
  const updateSubs = (p: Partial<EditorSubtitleConfig>) =>
    onUpdateProject({ subtitles: { ...project.subtitles, ...p } });
  const updateWm = (p: Partial<WatermarkConfig>) =>
    onUpdateProject({ watermark: { ...project.watermark, ...p } });
  const updateExp = (p: Partial<ExportConfig>) =>
    onUpdateProject({ exportConfig: { ...project.exportConfig, ...p } });

  const filteredShots = project.shots.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.id.toLowerCase().includes(q) ||
      s.speaker.toLowerCase().includes(q) ||
      s.dialogue.toLowerCase().includes(q) ||
      s.title.toLowerCase().includes(q)
    );
  });

  const arClass =
    project.exportConfig.aspectRatio === '9:16'
      ? 'ar-9-16'
      : project.exportConfig.aspectRatio === '1:1'
        ? 'ar-1-1'
        : 'ar-16-9';

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        {/* Sub-Toolbar matching original Flow Editor & Moving Watermark Studio */}
        <div
          className="panel"
          style={{
            padding: '10px 16px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Merger & Export Studio:
            </span>
            <div className="seg-group" style={{ padding: 3 }}>
              <button
                id="btn-mode-timeline"
                type="button"
                className={`seg-btn ${subMode === 'timeline' ? 'active' : ''}`}
                onClick={() => setSubMode('timeline')}
              >
                <Scissors size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />
                Flow Editor (Timeline)
              </button>
              <button
                id="btn-mode-watermark"
                type="button"
                className={`seg-btn ${subMode === 'watermark' ? 'active' : ''}`}
                onClick={() => setSubMode('watermark')}
              >
                <Sparkles size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />
                Moving Watermark Studio
              </button>
            </div>
            <span className="badge badge-neutral">
              {project.shots.length} Clips ({fmtTc(totalDur)})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {project.lastExportPath && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenExport}>
                <FolderOpen size={14} />
                <span>Open / Download MP4</span>
              </button>
            )}
            <button
              id="btn-export-master-mp4"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isExporting || project.shots.length === 0}
              onClick={onExportVideo}
            >
              {isExporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
              <span>{isExporting ? 'Exporting MP4...' : 'Export Final MP4'}</span>
            </button>
          </div>
        </div>

        {/* 1-Click Creator Format Presets */}
        <div className="quick-preset-row">
          {(
            [
              {
                id: 'yt',
                title: 'YouTube 16:9 Cinema',
                sub: '1080p · Cinema Box subtitles · Crossfade',
                active:
                  project.exportConfig.aspectRatio === '16:9' &&
                  project.subtitles.preset === 'cinema-box',
                apply: () =>
                  onUpdateProject({
                    aspectRatio: '16:9',
                    exportConfig: {
                      ...project.exportConfig,
                      aspectRatio: '16:9',
                      resolution: '1080p',
                      transition: 'crossfade',
                    },
                    subtitles: { ...project.subtitles, enabled: true, preset: 'cinema-box' },
                  }),
              },
              {
                id: 'reels',
                title: 'Reels / Shorts 9:16 Bold',
                sub: '1080p vertical · Bold yellow hooks · Fast cut',
                active:
                  project.exportConfig.aspectRatio === '9:16' &&
                  project.subtitles.preset === 'reels-bold',
                apply: () =>
                  onUpdateProject({
                    aspectRatio: '9:16',
                    exportConfig: {
                      ...project.exportConfig,
                      aspectRatio: '9:16',
                      resolution: '1080p',
                      transition: 'cut',
                    },
                    subtitles: { ...project.subtitles, enabled: true, preset: 'reels-bold' },
                  }),
              },
              {
                id: 'square',
                title: 'Square 1:1 Social',
                sub: '1080x1080 · Minimal clean captions · Crossfade',
                active: project.exportConfig.aspectRatio === '1:1',
                apply: () =>
                  onUpdateProject({
                    aspectRatio: '1:1',
                    exportConfig: {
                      ...project.exportConfig,
                      aspectRatio: '1:1',
                      resolution: '1080p',
                      transition: 'crossfade',
                    },
                    subtitles: { ...project.subtitles, enabled: true, preset: 'minimal-clean' },
                  }),
              },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              className={`quick-preset-card ${p.active ? 'active' : ''}`}
              onClick={p.apply}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{p.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{p.sub}</div>
            </button>
          ))}
        </div>

        {/* Main Editor Grid: Media Pool (Left) + Program Monitor (Right) */}
        <div className="split-2" style={{ alignItems: 'stretch' }}>
          {/* LEFT: Media Pool OR Moving Watermark Controls */}
          {subMode === 'timeline' ? (
            <section className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="panel-header" style={{ marginBottom: 0 }}>
                <h2 className="panel-title">Media Pool ({project.shots.length})</h2>
                <button type="button" className="btn btn-secondary btn-xs" onClick={onUploadBgm}>
                  <Music size={12} />
                  <span>{project.audio.bgmName ? 'Change BGM' : 'Add BGM'}</span>
                </button>
              </div>

              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 30, fontSize: 12.5 }}
                  placeholder="Filter clips by Shot ID, Speaker, Dialogue..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div style={{ flex: 1, maxHeight: 310, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
                {filteredShots.map((s) => {
                  const idx = project.shots.findIndex((x) => x.id === s.id);
                  const active = idx === safeIdx;
                  return (
                    <div
                      key={s.id}
                      className={`project-list-item ${active ? 'active' : ''}`}
                      style={{ marginBottom: 0, padding: '9px 10px' }}
                      onClick={() => setActiveIdx(idx)}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                          <span className="scene-index-tag">{s.id}</span>
                          <strong style={{ fontSize: 12.5 }}>{s.speaker}</strong>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--accent)', marginLeft: 'auto' }}>
                            {(s.actualDurationSec || s.durationSec).toFixed(1)}s
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {s.dialogue || s.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        title="Replace / Import local MP4"
                        onClick={(e) => {
                          e.stopPropagation();
                          onImportShotClip(s.id);
                        }}
                      >
                        <Upload size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            /* Moving Watermark Studio Panel */
            <section className="panel" style={{ padding: 16 }}>
              <div className="panel-header" style={{ marginBottom: 12 }}>
                <h2 className="panel-title">
                  <Sparkles size={15} color="#10b981" />
                  <span>Moving Watermark Studio</span>
                </h2>
                <button
                  type="button"
                  className={`switch ${project.watermark.enabled ? 'on' : ''}`}
                  onClick={() => updateWm({ enabled: !project.watermark.enabled })}
                />
              </div>

              <div className="field">
                <span className="label">Watermark Type</span>
                <div className="seg-group">
                  {(['text', 'image'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`seg-btn ${project.watermark.type === t ? 'active' : ''}`}
                      onClick={() => updateWm({ type: t })}
                    >
                      {t === 'text' ? 'Text Watermark' : 'PNG Logo'}
                    </button>
                  ))}
                </div>
              </div>

              {project.watermark.type === 'text' ? (
                <div className="field">
                  <label className="label">Watermark Text / Channel Name</label>
                  <input
                    className="input"
                    value={project.watermark.text}
                    onChange={(e) => updateWm({ text: e.target.value })}
                  />
                </div>
              ) : (
                <div className="field">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onUploadWatermarkImage}>
                    <Upload size={13} />
                    <span>
                      {project.watermark.imagePath
                        ? project.watermark.imagePath.split(/[\\/]/).pop()
                        : 'Upload Transparent PNG Logo'}
                    </span>
                  </button>
                </div>
              )}

              <div className="field">
                <label className="label">Motion Path (Anti-Reupload Floating Protection)</label>
                <select
                  className="select"
                  value={project.watermark.motion}
                  onChange={(e) => updateWm({ motion: e.target.value as WatermarkMotion })}
                >
                  <option value="bounce">Floating Diagonal Bounce</option>
                  <option value="corner-cycle">Corner-to-Corner Cycle</option>
                  <option value="horizontal-scroll">Horizontal Top Scroll</option>
                  <option value="static">Static Corner Fixed</option>
                </select>
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="label">
                    <span>Opacity</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(project.watermark.opacity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={Math.round(project.watermark.opacity * 100)}
                    onChange={(e) => updateWm({ opacity: Number(e.target.value) / 100 })}
                  />
                </div>
                <div className="field">
                  <label className="label">
                    <span>Motion Speed</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{project.watermark.speed}x</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={project.watermark.speed}
                    onChange={(e) => updateWm({ speed: Number(e.target.value) })}
                  />
                </div>
              </div>

              {project.watermark.motion === 'static' && (
                <div className="field">
                  <label className="label">Fixed Corner</label>
                  <select
                    className="select"
                    value={project.watermark.position}
                    onChange={(e) => updateWm({ position: e.target.value as WatermarkPosition })}
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
              )}
            </section>
          )}

          {/* RIGHT: Program Monitor */}
          <section className="monitor-stage">
            <div
              style={{
                padding: '8px 14px',
                background: 'var(--bg-panel)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 13 }}>Program Monitor: {project.name}</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    className={`btn btn-xs ${project.exportConfig.aspectRatio === ar ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => updateExp({ aspectRatio: ar })}
                  >
                    {ar === '9:16' ? '9:16 Shorts' : ar}
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn btn-xs ${project.watermark.enabled ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => updateWm({ enabled: !project.watermark.enabled })}
                >
                  Watermark {project.watermark.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="monitor-viewport" style={{ height: 320 }}>
              {exportedVideoUrl && !isPlaying ? (
                <video src={exportedVideoUrl} controls style={{ maxHeight: 300, maxWidth: '94%', borderRadius: 6 }} />
              ) : (
                <div className={`monitor-frame ${arClass}`}>
                  {currentShot?.videoUrl ? (
                    <video
                      key={currentShot.id}
                      src={currentShot.videoUrl}
                      autoPlay={isPlaying}
                      controls={false}
                      loop
                      playsInline
                    />
                  ) : (
                    <div
                      style={{
                        padding: project.subtitles.enabled ? '12px 14px 86px' : '18px',
                        textAlign: 'center',
                        color: 'var(--text-secondary)',
                        fontSize: 12,
                      }}
                    >
                      <Film size={26} color="#f59e0b" style={{ marginBottom: 6 }} />
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {currentShot ? `${currentShot.id} · ${currentShot.title}` : 'No Clips Yet'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        Generate clips on Google Flow in Tab 4 or import local MP4s
                      </div>
                    </div>
                  )}

                  {/* Cinema Subtitle Overlay + Speaker Badge matching frame_18.jpg */}
                  {project.subtitles.enabled && currentShot?.dialogue && (
                    <div className={`monitor-subtitle-overlay ${project.subtitles.position}`}>
                      {project.subtitles.showSpeakerBadge && currentShot.speaker && (
                        <div style={{ marginBottom: 4 }}>
                          <span
                            style={{
                              display: 'inline-block',
                              background: 'rgba(245, 158, 11, 0.92)',
                              color: '#111317',
                              fontWeight: 700,
                              fontSize: 10.5,
                              padding: '2px 8px',
                              borderRadius: 99,
                            }}
                          >
                            {currentShot.speaker}
                          </span>
                        </div>
                      )}
                      <span
                        className={
                          project.subtitles.preset === 'reels-bold'
                            ? 'sub-preset-reels-bold'
                            : 'sub-preset-minimal-clean'
                        }
                        style={{ fontSize: project.exportConfig.aspectRatio === '9:16' ? 11 : 13 }}
                      >
                        "{currentShot.dialogue}"
                      </span>
                    </div>
                  )}

                  {/* Live Watermark Indicator */}
                  {project.watermark.enabled && (
                    <div
                      className={`monitor-watermark ${project.watermark.position}`}
                      style={{ opacity: project.watermark.opacity }}
                    >
                      {project.watermark.text} {project.watermark.motion !== 'static' ? `(${project.watermark.motion})` : ''}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="monitor-controls">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={safeIdx <= 0}
                  onClick={() => setActiveIdx(Math.max(0, safeIdx - 1))}
                >
                  <SkipBack size={13} />
                </button>
                <button
                  id="btn-play-preview"
                  type="button"
                  className="btn btn-primary btn-xs"
                  disabled={project.shots.length === 0}
                  onClick={() => setIsPlaying((p) => !p)}
                >
                  {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                  <span>{isPlaying ? 'Pause' : 'Play Preview'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={safeIdx >= project.shots.length - 1}
                  onClick={() => setActiveIdx(Math.min(project.shots.length - 1, safeIdx + 1))}
                >
                  <SkipForward size={13} />
                </button>
              </div>
              <div className="timecode">
                {fmtTc(elapsedBefore)} / {fmtTc(totalDur)}
              </div>
              <span className="badge badge-ok">IN-BUILT FFMPEG</span>
            </div>
          </section>
        </div>

        {/* Multi-Track Sequence Timeline matching frame_18.jpg */}
        <section className="timeline-panel">
          <div className="panel-header" style={{ marginBottom: 12 }}>
            <h2 className="panel-title">Multi-Track Sequence: {project.shots.length} Clips</h2>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select"
                style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
                value={project.subtitles.preset}
                onChange={(e) => updateSubs({ preset: e.target.value as SubtitleStylePreset })}
              >
                <option value="cinema-box">Subs: Cinema Box</option>
                <option value="reels-bold">Subs: Reels Bold</option>
                <option value="minimal-clean">Subs: Minimal</option>
              </select>
              <select
                className="select"
                style={{ width: 125, padding: '4px 8px', fontSize: 12 }}
                value={project.exportConfig.resolution}
                onChange={(e) => updateExp({ resolution: e.target.value as ExportConfig['resolution'] })}
              >
                <option value="1080p">Export: 1080p</option>
                <option value="720p">Export: 720p</option>
                <option value="4k">Export: 4K</option>
              </select>
              <select
                className="select"
                style={{ width: 135, padding: '4px 8px', fontSize: 12 }}
                value={project.exportConfig.transition}
                onChange={(e) => updateExp({ transition: e.target.value as TransitionType })}
              >
                <option value="crossfade">Crossfade</option>
                <option value="fade-black">Fade to Black</option>
                <option value="cut">Hard Cut</option>
              </select>
              <input
                className="input mono-input"
                style={{ width: 190, padding: '4px 8px', fontSize: 12 }}
                value={project.exportConfig.outputFileName}
                onChange={(e) => updateExp({ outputFileName: e.target.value })}
                title="Output MP4 file name"
              />
            </div>
          </div>

          {/* V2 Titles/Logo */}
          <div className="timeline-track-row">
            <div className="track-label">
              <Captions size={12} color="#f59e0b" /> V2 Titles
            </div>
            <div className="track-lane">
              <div
                className="track-block"
                style={{
                  background: 'rgba(234, 88, 12, 0.25)',
                  borderColor: 'rgba(234, 88, 12, 0.5)',
                  color: '#fed7aa',
                }}
                onClick={() => updateSubs({ enabled: !project.subtitles.enabled })}
              >
                {project.subtitles.enabled ? 'Master Subtitles' : 'Subtitles OFF'} &{' '}
                {project.watermark.enabled
                  ? `Floating Watermark (${project.watermark.motion})`
                  : 'Watermark OFF'}
              </div>
            </div>
          </div>

          {/* V1 Video */}
          <div className="timeline-track-row">
            <div className="track-label">
              <Film size={12} color="#38bdf8" /> V1 Video
            </div>
            <div className="track-lane">
              {project.shots.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  className={`track-block video ${idx === safeIdx ? 'active' : ''}`}
                  onClick={() => setActiveIdx(idx)}
                >
                  {s.id} · {(s.actualDurationSec || s.durationSec).toFixed(1)}s
                </button>
              ))}
            </div>
          </div>

          {/* A1 Dialogue */}
          <div className="timeline-track-row">
            <div className="track-label">A1 Audio</div>
            <div className="track-lane">
              {project.shots.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  className="track-block subs"
                  onClick={() => setActiveIdx(idx)}
                >
                  {s.id} ({s.speaker})
                </button>
              ))}
            </div>
          </div>

          {/* A2 BGM Score */}
          <div className="timeline-track-row">
            <div className="track-label">
              <Music size={12} color="#a1a8b5" /> A2 BGM
            </div>
            <div className="track-lane" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="track-block bgm" style={{ flex: 1 }}>
                {project.audio.bgmPath
                  ? `Cinematic Background Score (${project.audio.bgmName}) · Vol ${Math.round(project.audio.bgmVolume * 100)}% · ${project.audio.autoDucking ? 'Auto-Ducking ON' : 'Flat Mix'}`
                  : 'Click "Add BGM" to layer Cinematic Background Score with Auto-Ducking'}
              </div>
              {project.audio.bgmPath && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 6px' }}>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    style={{ width: 80 }}
                    value={Math.round(project.audio.bgmVolume * 100)}
                    onChange={(e) => updateAudio({ bgmVolume: Number(e.target.value) / 100 })}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => updateAudio({ bgmPath: undefined, bgmName: undefined })}
                  >
                    <Trash2 size={12} color="#ef4444" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Render Progress */}
        {renderProgress && (
          <section className="panel" style={{ marginTop: 14, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                {renderProgress.stage === 'done' ? (
                  <CheckCircle2 size={16} color="#10b981" />
                ) : (
                  <Loader2 size={16} color="#f59e0b" className={isExporting ? 'spin' : ''} />
                )}
                <strong>{renderProgress.message}</strong>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                {renderProgress.percent}%
              </span>
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill ${renderProgress.stage === 'done' ? 'ok' : ''}`}
                style={{ width: `${renderProgress.percent}%` }}
              />
            </div>
            {renderProgress.outputPath && (
              <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 12, color: '#6ee7b7' }}>
                Saved: {renderProgress.outputPath}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
