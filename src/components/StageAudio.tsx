import {
  ArrowRight,
  Captions,
  CheckCircle2,
  Loader2,
  Mic,
  Music,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AudioConfig,
  StoryProject,
  SubtitleConfig,
  SubtitleStylePreset,
  TtsVoiceOption,
} from '../shared/types';

interface StageAudioProps {
  project: StoryProject;
  voices: TtsVoiceOption[];
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onGenerateVoiceover: (sceneId: string) => Promise<void>;
  onGenerateAllVoiceovers: () => Promise<void>;
  onUploadBgm: () => Promise<void>;
  onNextStage: () => void;
}

export function StageAudio({
  project,
  voices,
  onUpdateProject,
  onGenerateVoiceover,
  onGenerateAllVoiceovers,
  onUploadBgm,
  onNextStage,
}: StageAudioProps) {
  const updateAudio = (patch: Partial<AudioConfig>) => {
    onUpdateProject({ audio: { ...project.audio, ...patch } });
  };

  const updateSubs = (patch: Partial<SubtitleConfig>) => {
    onUpdateProject({ subtitles: { ...project.subtitles, ...patch } });
  };

  const updateNarration = (sceneId: string, narration: string) => {
    onUpdateProject({
      scenes: project.scenes.map((s) => (s.id === sceneId ? { ...s, narration } : s)),
    });
  };

  const busy = project.scenes.some((s) => s.audioStatus === 'generating');
  const readyVoices = project.scenes.filter((s) => Boolean(s.audioPath)).length;

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Voiceover (Free Edge TTS), Music & Subtitles</h1>
            <p className="stage-sub">
              Free neural Hindi / Hinglish / English voiceovers generate karo, background music mix karo, aur Reels/Cinema subtitles style set karo ({readyVoices}/{project.scenes.length} voices ready).
            </p>
          </div>
          <div className="stage-actions">
            <button
              id="btn-gen-all-vo"
              type="button"
              className="btn btn-primary"
              disabled={busy || project.scenes.length === 0}
              onClick={onGenerateAllVoiceovers}
            >
              {busy ? <Loader2 size={15} className="spin" /> : <Mic size={15} />}
              <span>Generate All Voiceovers</span>
            </button>
            <button id="btn-goto-export" type="button" className="btn btn-secondary" onClick={onNextStage}>
              <span>Timeline & Export</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="split-2">
          {/* LEFT: Voice, BGM & Subtitle Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Mic size={15} color="#38bdf8" />
                  <span>Neural Voiceover Engine</span>
                </h2>
                <span className="badge badge-ok">100% Free</span>
              </div>

              <div className="field">
                <label className="label" htmlFor="select-tts-voice">Narrator Voice</label>
                <select
                  id="select-tts-voice"
                  className="select"
                  value={project.audio.voiceId}
                  onChange={(e) => updateAudio({ voiceId: e.target.value })}
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="label" htmlFor="select-tts-rate">Speech Speed</label>
                  <select
                    id="select-tts-rate"
                    className="select mono-input"
                    value={project.audio.rate}
                    onChange={(e) => updateAudio({ rate: e.target.value })}
                  >
                    <option value="-15%">-15% (Slow Cinema)</option>
                    <option value="-5%">-5% (Calm)</option>
                    <option value="+0%">Normal (0%)</option>
                    <option value="+10%">+10% (Engaging Reels)</option>
                    <option value="+20%">+20% (Fast Hook)</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="select-tts-pitch">Voice Pitch</label>
                  <select
                    id="select-tts-pitch"
                    className="select mono-input"
                    value={project.audio.pitch}
                    onChange={(e) => updateAudio({ pitch: e.target.value })}
                  >
                    <option value="-4Hz">-4Hz (Deeper)</option>
                    <option value="-2Hz">-2Hz (Warm)</option>
                    <option value="+0Hz">Natural (0Hz)</option>
                    <option value="+2Hz">+2Hz (Bright)</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Music size={15} color="#f59e0b" />
                  <span>Background Music & Mix</span>
                </h2>
              </div>

              <div className="field">
                {project.audio.bgmPath ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '9px 11px',
                      borderRadius: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Volume2 size={15} color="#f59e0b" />
                      <span
                        style={{
                          fontSize: 12.5,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {project.audio.bgmName || project.audio.bgmPath.split(/[\\/]/).pop()}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => updateAudio({ bgmPath: undefined, bgmName: undefined })}
                    >
                      <Trash2 size={13} color="#ef4444" />
                    </button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-secondary" onClick={onUploadBgm}>
                    <Upload size={14} />
                    <span>Import Background Music (.mp3 / .wav)</span>
                  </button>
                )}
              </div>

              <div className="field">
                <label className="label" htmlFor="range-bgm-vol">
                  <span>Music Volume (Auto-Ducked Under Voice)</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                    {Math.round(project.audio.bgmVolume * 100)}%
                  </span>
                </label>
                <input
                  id="range-bgm-vol"
                  type="range"
                  min={5}
                  max={60}
                  value={Math.round(project.audio.bgmVolume * 100)}
                  onChange={(e) => updateAudio({ bgmVolume: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Broadcast Loudness Normalization</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Applies FFmpeg EBU R128 loudnorm (-16 LUFS)
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${project.audio.normalizeAudio ? 'on' : ''}`}
                  onClick={() => updateAudio({ normalizeAudio: !project.audio.normalizeAudio })}
                  aria-label="Toggle audio normalization"
                />
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Captions size={15} color="#10b981" />
                  <span>Auto Subtitles Styling</span>
                </h2>
                <button
                  type="button"
                  className={`switch ${project.subtitles.enabled ? 'on' : ''}`}
                  onClick={() => updateSubs({ enabled: !project.subtitles.enabled })}
                  aria-label="Toggle subtitles"
                />
              </div>

              {project.subtitles.enabled && (
                <>
                  <div className="field">
                    <span className="label">Caption Style Preset</span>
                    <div className="seg-group">
                      {(
                        [
                          ['reels-bold', 'Reels Bold'],
                          ['cinema-classic', 'Cinema'],
                          ['minimal-clean', 'Minimal'],
                        ] as Array<[SubtitleStylePreset, string]>
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`seg-btn ${project.subtitles.preset === id ? 'active' : ''}`}
                          onClick={() => updateSubs({ preset: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field-row">
                    <div className="field">
                      <label className="label" htmlFor="range-sub-size">
                        <span>Font Size</span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{project.subtitles.fontSize}px</span>
                      </label>
                      <input
                        id="range-sub-size"
                        type="range"
                        min={26}
                        max={64}
                        value={project.subtitles.fontSize}
                        onChange={(e) => updateSubs({ fontSize: Number(e.target.value) })}
                      />
                    </div>
                    <div className="field">
                      <span className="label">Position</span>
                      <div className="seg-group">
                        {(['bottom', 'center'] as const).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            className={`seg-btn ${project.subtitles.position === pos ? 'active' : ''}`}
                            onClick={() => updateSubs({ position: pos })}
                          >
                            {pos === 'bottom' ? 'Bottom' : 'Center'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Live Caption Preview Box */}
                  <div
                    style={{
                      position: 'relative',
                      height: 82,
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #1b202b 0%, #0d0f14 100%)',
                      border: '1px solid var(--border-subtle)',
                      display: 'grid',
                      placeItems: 'center',
                      padding: 12,
                      marginBottom: 12,
                    }}
                  >
                    <span
                      className={`sub-preset-${project.subtitles.preset}`}
                      style={{ fontSize: Math.min(20, Math.round(project.subtitles.fontSize * 0.4)) }}
                    >
                      Har bada sapna ek chhoti chingari se shuru hota hai.
                    </span>
                  </div>

                  <div className="toggle-row">
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Burn Subtitles Into Video</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Hardcode captions directly into final MP4 via FFmpeg
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`switch ${project.subtitles.burnIn ? 'on' : ''}`}
                      onClick={() => updateSubs({ burnIn: !project.subtitles.burnIn })}
                      aria-label="Toggle burn-in subtitles"
                    />
                  </div>
                </>
              )}
            </section>
          </div>

          {/* RIGHT: Per-Scene Voiceover Lines & Audio Players */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Scene Narration & Voice Tracks ({project.scenes.length})</h2>
              <span className="panel-subtitle">Edge TTS auto-syncs clip timing with speech duration</span>
            </div>

            {project.scenes.length === 0 ? (
              <div className="empty-state">
                <Mic size={32} color="#38bdf8" />
                <h3>No Narration Lines Yet</h3>
                <p style={{ fontSize: 13 }}>Stage 1 mein story create karo.</p>
              </div>
            ) : (
              <div className="scene-script-list">
                {project.scenes.map((scene, idx) => {
                  const isGen = scene.audioStatus === 'generating';
                  return (
                    <article key={scene.id} className="scene-script-card">
                      <div className="scene-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span className="scene-index-tag">SCENE {String(idx + 1).padStart(2, '0')}</span>
                          <strong style={{ fontSize: 13.5 }}>{scene.title}</strong>
                          {scene.audioPath && (
                            <span className="badge badge-ok">
                              <CheckCircle2 size={10} /> {scene.audioDurationSec || scene.durationSec}s
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          disabled={isGen}
                          onClick={() => onGenerateVoiceover(scene.id)}
                        >
                          {isGen ? <Loader2 size={12} className="spin" /> : <Mic size={12} />}
                          <span>{scene.audioPath ? 'Regenerate Voice' : 'Generate Voice'}</span>
                        </button>
                      </div>

                      <textarea
                        className="textarea"
                        style={{ minHeight: 56, marginBottom: scene.audioUrl ? 10 : 0 }}
                        value={scene.narration}
                        onChange={(e) => updateNarration(scene.id, e.target.value)}
                      />

                      {scene.audioUrl && (
                        <audio
                          controls
                          src={scene.audioUrl}
                          style={{ width: '100%', height: 34 }}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
