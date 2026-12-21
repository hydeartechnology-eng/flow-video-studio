import { useState } from 'react';
import {
  ArrowRight,
  Download,
  Film,
  Loader2,
  Lock,
  Sparkles,
  Upload,
  CheckCircle2,
  AlertCircle,
  Code2,
  Clapperboard,
} from 'lucide-react';
import type { SceneItem, StoryProject, VideoProvider } from '../shared/types';
import { compileScenePrompt } from '../lib/promptCompiler';

interface StageScenesProps {
  project: StoryProject;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onGenerateClip: (sceneId: string, demoMode?: boolean) => Promise<void>;
  onGenerateAllClips: (demoMode?: boolean) => Promise<void>;
  onImportClip: (sceneId: string) => Promise<void>;
  onNextStage: () => void;
}

const PROVIDERS: Array<{ id: VideoProvider; label: string }> = [
  { id: 'free-ai-motion', label: 'Free AI Image + Motion (0 Cost)' },
  { id: 'veo', label: 'Google Gemini Omni 1.2 (Paid API)' },
  { id: 'fal-kling', label: 'Fal.ai Kling 2.1 (Paid API)' },
  { id: 'fal-wan', label: 'Fal.ai Wan Video (Paid API)' },
  { id: 'image-kenburns', label: 'Nano Banana / Flux + Motion' },
];

export function StageScenes({
  project,
  onUpdateProject,
  onGenerateClip,
  onGenerateAllClips,
  onImportClip,
  onNextStage,
}: StageScenesProps) {
  const [inspectSceneId, setInspectSceneId] = useState<string | null>(null);
  const [globalProvider, setGlobalProvider] = useState<VideoProvider>('free-ai-motion');

  const updateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    onUpdateProject({
      scenes: project.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    });
  };

  const toggleSceneCharacter = (scene: SceneItem, charId: string) => {
    const exists = scene.characterIds.includes(charId);
    const nextIds = exists
      ? scene.characterIds.filter((id) => id !== charId)
      : [...scene.characterIds, charId];
    updateScene(scene.id, { characterIds: nextIds });
  };

  const applyProviderToAll = (provider: VideoProvider) => {
    setGlobalProvider(provider);
    onUpdateProject({
      scenes: project.scenes.map((s) => ({ ...s, provider })),
    });
  };

  const readyCount = project.scenes.filter((s) => Boolean(s.videoPath || s.imagePath)).length;
  const busy = project.scenes.some((s) => s.videoStatus === 'generating' || s.videoStatus === 'downloading');

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Scenes, AI Video Generation & Auto-Download</h1>
            <p className="stage-sub">
              Har scene apni locked Character DNA + Reference Image ke saath video generate karke seedha local project folder mein download karti hai ({readyCount}/{project.scenes.length} ready).
            </p>
          </div>
          <div className="stage-actions">
            <select
              className="select"
              style={{ width: 210 }}
              value={globalProvider}
              onChange={(e) => applyProviderToAll(e.target.value as VideoProvider)}
              aria-label="Global video provider"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  Engine: {p.label}
                </option>
              ))}
            </select>
            <button
              id="btn-demo-clips-all"
              type="button"
              className="btn btn-secondary"
              disabled={busy || project.scenes.length === 0}
              onClick={() => onGenerateAllClips(true)}
              title="Render offline demo motion clips via FFmpeg to test full export without spending API credits"
            >
              <Clapperboard size={15} />
              <span>Demo Clips (Free)</span>
            </button>
            <button
              id="btn-gen-all-clips"
              type="button"
              className="btn btn-primary"
              disabled={busy || project.scenes.length === 0}
              onClick={() => onGenerateAllClips(false)}
            >
              {busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
              <span>Generate & Download All</span>
            </button>
            <button id="btn-goto-audio" type="button" className="btn btn-secondary" onClick={onNextStage}>
              <span>Voice & Subs</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {project.scenes.length === 0 ? (
          <div className="empty-state">
            <Film size={36} color="#f59e0b" />
            <h3>No Scenes to Generate</h3>
            <p style={{ fontSize: 13.5 }}>Pehle Stage 1 mein Story & Scenes create karo.</p>
          </div>
        ) : (
          <div className="clip-grid">
            {project.scenes.map((scene, idx) => {
              const compiled = compileScenePrompt(
                scene,
                project.characters,
                project.style,
                project.styleBible
              );
              const isInspecting = inspectSceneId === scene.id;
              const isWorking = scene.videoStatus === 'generating' || scene.videoStatus === 'downloading';

              return (
                <article key={scene.id} className="clip-card">
                  <div className={`clip-preview ${project.aspectRatio === '9:16' ? 'portrait' : ''}`}>
                    {scene.videoUrl ? (
                      <video src={scene.videoUrl} controls muted playsInline />
                    ) : scene.imageUrl ? (
                      <img src={scene.imageUrl} alt={scene.title} />
                    ) : (
                      <div className="clip-placeholder">
                        {isWorking ? (
                          <>
                            <Loader2 size={28} color="#f59e0b" className="spin" />
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {scene.progress > 85 ? 'Downloading MP4...' : `Generating (${scene.progress}%)`}
                            </strong>
                          </>
                        ) : scene.videoPath ? (
                          <>
                            <CheckCircle2 size={28} color="#10b981" />
                            <strong style={{ color: '#6ee7b7' }}>Clip Ready</strong>
                            <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                              {scene.videoPath.split(/[\\/]/).pop()}
                            </span>
                          </>
                        ) : (
                          <>
                            <Film size={28} />
                            <span>Waiting to Generate or Import Clip</span>
                          </>
                        )}
                      </div>
                    )}

                    <div
                      style={{
                        position: 'absolute',
                        top: 10,
                        left: 10,
                        display: 'flex',
                        gap: 6,
                      }}
                    >
                      <span className="scene-index-tag">#{String(idx + 1).padStart(2, '0')}</span>
                      <span className="badge badge-neutral">{scene.durationSec}s</span>
                    </div>

                    {compiled.lockedCharacters.length > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                        }}
                      >
                        <span className="badge badge-ok">
                          <Lock size={10} /> {compiled.lockedCharacters.length} Locked
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="clip-body">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 14.5 }}>
                        {scene.title}
                      </strong>
                      <select
                        className="select"
                        style={{ width: 170, padding: '4px 8px', fontSize: 12 }}
                        value={scene.provider}
                        onChange={(e) => updateScene(scene.id, { provider: e.target.value as VideoProvider })}
                      >
                        {PROVIDERS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Character Lock Chips */}
                    {project.characters.length > 0 && (
                      <div className="char-chip-row">
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 2 }}>
                          Cast:
                        </span>
                        {project.characters.map((c) => {
                          const active = scene.characterIds.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              className={`char-mini-chip ${active ? '' : 'inactive'}`}
                              onClick={() => toggleSceneCharacter(scene, c.id)}
                              title={active ? `Remove ${c.name} from scene` : `Inject ${c.name} DNA into scene`}
                            >
                              {c.referenceImageUrl ? (
                                <img src={c.referenceImageUrl} alt="" className="char-mini-avatar" />
                              ) : (
                                <span className="char-mini-avatar">{c.name[0]}</span>
                              )}
                              <span>{c.name}</span>
                              {active && c.consistencyLocked && <Lock size={10} color="#10b981" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {scene.visualPrompt}
                    </p>

                    {isInspecting && (
                      <div>
                        <div className="label" style={{ marginBottom: 4 }}>
                          <span>Compiled Consistency Prompt (Sent to Video Model)</span>
                        </div>
                        <div className="prompt-preview">{compiled.prompt}</div>
                      </div>
                    )}

                    {isWorking && (
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${Math.max(8, scene.progress)}%` }} />
                      </div>
                    )}

                    {scene.error && (
                      <div
                        style={{
                          display: 'flex',
                          gap: 6,
                          alignItems: 'flex-start',
                          fontSize: 11.5,
                          color: '#fca5a5',
                          background: 'var(--danger-soft)',
                          padding: '7px 9px',
                          borderRadius: 6,
                        }}
                      >
                        <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>{scene.error}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 7, marginTop: 'auto', paddingTop: 4, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        style={{ flex: 1 }}
                        disabled={isWorking}
                        onClick={() => onGenerateClip(scene.id, false)}
                      >
                        {isWorking ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                        <span>Generate & Download</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        disabled={isWorking}
                        onClick={() => onImportClip(scene.id)}
                        title="Import local MP4 or Image clip"
                      >
                        <Upload size={12} />
                        <span>Import</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setInspectSceneId(isInspecting ? null : scene.id)}
                        title="Inspect compiled consistency prompt"
                      >
                        <Code2 size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
