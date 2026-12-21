import { useState } from 'react';
import {
  ArrowRight,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  Users,
  Clock,
} from 'lucide-react';
import type { AspectRatio, SceneItem, StoryProject, VisualStyle } from '../shared/types';
import { VISUAL_STYLE_PRESETS } from '../lib/promptCompiler';

interface StageStoryProps {
  project: StoryProject;
  isGenerating: boolean;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onGenerateStory: () => Promise<void>;
  onNextStage: () => void;
}

const QUICK_IDEAS = [
  'Ek chhote gaon ka ladka jo raat bhar mehnat karke apna AI startup khada karta hai',
  'A lone time-traveler in ancient Varanasi trying to protect a glowing golden astrolabe',
  'Two street musicians in Mumbai monsoon rain who go viral overnight',
];

export function StageStory({
  project,
  isGenerating,
  onUpdateProject,
  onGenerateStory,
  onNextStage,
}: StageStoryProps) {
  const [expandedSceneId, setExpandedSceneId] = useState<string | null>(null);

  const updateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    onUpdateProject({
      scenes: project.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    });
  };

  const addBlankScene = () => {
    const nextIdx = project.scenes.length;
    const newScene: SceneItem = {
      id: `scene_${Math.random().toString(36).slice(2, 10)}`,
      index: nextIdx,
      title: `Scene ${nextIdx + 1}`,
      durationSec: project.defaultSceneDuration || 5,
      narration: '',
      visualPrompt: '',
      cameraMovement: 'Slow cinematic dolly-in',
      lightingMood: 'Warm golden hour lighting',
      characterIds: project.characters[0] ? [project.characters[0].id] : [],
      provider: 'free-ai-motion',
      videoStatus: 'idle',
      audioStatus: 'idle',
      progress: 0,
    };
    onUpdateProject({ scenes: [...project.scenes, newScene] });
    setExpandedSceneId(newScene.id);
  };

  const removeScene = (sceneId: string) => {
    const filtered = project.scenes
      .filter((s) => s.id !== sceneId)
      .map((s, idx) => ({ ...s, index: idx }));
    onUpdateProject({ scenes: filtered });
  };

  const totalSec = project.scenes.reduce((acc, s) => acc + (s.audioDurationSec || s.durationSec || 5), 0);

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Story & Scene Script Studio</h1>
            <p className="stage-sub">
              Apna idea likho — AI automatically complete story, locked Character Bible, aur har scene ka visual + narration script bana dega.
            </p>
          </div>
          <div className="stage-actions">
            {project.scenes.length > 0 && (
              <button id="btn-goto-characters" type="button" className="btn btn-primary" onClick={onNextStage}>
                <span>Lock Characters ({project.characters.length})</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="split-2">
          {/* LEFT: Story Generator Controls */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Wand2 size={16} color="#f59e0b" />
                <span>Story Blueprint</span>
              </h2>
              <span className="badge badge-neutral">{project.aspectRatio}</span>
            </div>

            <div className="field">
              <label className="label" htmlFor="input-story-topic">
                <span>Story Idea / Topic</span>
                <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>Hindi, Hinglish, or English</span>
              </label>
              <textarea
                id="input-story-topic"
                className="textarea"
                rows={4}
                placeholder="Example: Ek middle-class ladka jo purane laptop se apni pehli AI film banata hai aur Cannes pahunch jaata hai..."
                value={project.topic}
                onChange={(e) => onUpdateProject({ topic: e.target.value })}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {QUICK_IDEAS.map((idea, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      fontSize: 11,
                    }}
                    onClick={() => onUpdateProject({ topic: idea })}
                  >
                    Try Idea {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="label">Visual Style Lock</span>
              <div className="style-grid">
                {(Object.keys(VISUAL_STYLE_PRESETS) as VisualStyle[]).map((styleKey) => {
                  const preset = VISUAL_STYLE_PRESETS[styleKey];
                  const active = project.style === styleKey;
                  return (
                    <button
                      key={styleKey}
                      type="button"
                      className={`style-option ${active ? 'active' : ''}`}
                      onClick={() => onUpdateProject({ style: styleKey })}
                    >
                      <div className="style-option-title">{preset.label}</div>
                      <div className="style-option-sub">{preset.short}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <span className="label">Script Language</span>
                <div className="seg-group">
                  {(['Hinglish', 'Hindi', 'English'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      className={`seg-btn ${project.language === lang ? 'active' : ''}`}
                      onClick={() => onUpdateProject({ language: lang })}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="label">Aspect Ratio</span>
                <div className="seg-group">
                  {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      className={`seg-btn ${project.aspectRatio === ar ? 'active' : ''}`}
                      onClick={() => onUpdateProject({ aspectRatio: ar })}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label className="label" htmlFor="input-scene-count">
                  <span>Scenes</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                    {project.targetSceneCount}
                  </span>
                </label>
                <input
                  id="input-scene-count"
                  type="range"
                  min={3}
                  max={12}
                  value={project.targetSceneCount}
                  onChange={(e) => onUpdateProject({ targetSceneCount: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="input-scene-dur">
                  <span>Duration / Scene</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                    {project.defaultSceneDuration}s
                  </span>
                </label>
                <input
                  id="input-scene-dur"
                  type="range"
                  min={4}
                  max={10}
                  value={project.defaultSceneDuration}
                  onChange={(e) => onUpdateProject({ defaultSceneDuration: Number(e.target.value) })}
                />
              </div>
            </div>

            <button
              id="btn-generate-story"
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 8, padding: '11px 16px' }}
              disabled={isGenerating}
              onClick={onGenerateStory}
            >
              {isGenerating ? (
                <>
                  <Loader2 size={16} className="spin" />
                  <span>Generating Story & Character Bible...</span>
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  <span>Generate Full Story & Scenes</span>
                </>
              )}
            </button>
          </section>

          {/* RIGHT: Generated Script & Scene Breakdown */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {project.scenes.length === 0 ? (
              <div className="empty-state">
                <Sparkles size={34} color="#f59e0b" />
                <h3>No Scenes Yet</h3>
                <p style={{ maxWidth: 440, margin: '0 auto 16px', fontSize: 13.5 }}>
                  Left panel mein apna story topic dalo aur <strong>Generate Full Story & Scenes</strong> par click karo.
                  Gemini API key nahi hai? Koi baat nahi — smart built-in Demo Mode turant editable story aur locked characters bana dega!
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addBlankScene}>
                  <Plus size={14} />
                  <span>Or Add Scene Manually</span>
                </button>
              </div>
            ) : (
              <>
                <div className="panel" style={{ padding: 16 }}>
                  <div className="field-row" style={{ marginBottom: 10 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="input-project-name">Project Title</label>
                      <input
                        id="input-project-name"
                        className="input"
                        value={project.name}
                        onChange={(e) => onUpdateProject({ name: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <span className="label">Story Summary Metrics</span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', height: 38 }}>
                        <span className="badge badge-gold">
                          <Users size={11} /> {project.characters.length} Characters
                        </span>
                        <span className="badge badge-info">
                          <Clock size={11} /> ~{Math.round(totalSec)}s Total
                        </span>
                        <span className="badge badge-neutral">{project.scenes.length} Scenes</span>
                      </div>
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label" htmlFor="input-style-bible">
                      <span>Global Visual Style Bible (Applied to every scene for visual continuity)</span>
                    </label>
                    <textarea
                      id="input-style-bible"
                      className="textarea"
                      style={{ minHeight: 56 }}
                      value={project.styleBible}
                      onChange={(e) => onUpdateProject({ styleBible: e.target.value })}
                    />
                  </div>
                </div>

                <div className="panel-header" style={{ marginBottom: 0 }}>
                  <h2 className="panel-title">Scene-by-Scene Script ({project.scenes.length})</h2>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addBlankScene}>
                    <Plus size={14} />
                    <span>Add Scene</span>
                  </button>
                </div>

                <div className="scene-script-list">
                  {project.scenes.map((scene, idx) => {
                    const expanded = expandedSceneId === scene.id;
                    const linkedChars = project.characters.filter((c) => scene.characterIds.includes(c.id));
                    return (
                      <article key={scene.id} className="scene-script-card">
                        <div className="scene-card-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                            <span className="scene-index-tag">SCENE {String(idx + 1).padStart(2, '0')}</span>
                            <input
                              className="input"
                              style={{ padding: '5px 9px', fontWeight: 600, maxWidth: 260 }}
                              value={scene.title}
                              onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                            />
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              {linkedChars.map((c) => (
                                <span key={c.id} className="badge badge-info">
                                  {c.name}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="number"
                              min={2}
                              max={20}
                              className="input mono-input"
                              style={{ width: 64, padding: '4px 8px', textAlign: 'center' }}
                              value={scene.durationSec}
                              onChange={(e) =>
                                updateScene(scene.id, { durationSec: Math.max(2, Number(e.target.value) || 5) })
                              }
                              title="Duration in seconds"
                            />
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => setExpandedSceneId(expanded ? null : scene.id)}
                            >
                              {expanded ? 'Less' : 'Camera & Light'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Remove scene"
                              onClick={() => removeScene(scene.id)}
                            >
                              <Trash2 size={14} color="#ef4444" />
                            </button>
                          </div>
                        </div>

                        <div className="field-row">
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="label">Voiceover Narration ({project.language})</label>
                            <textarea
                              className="textarea"
                              style={{ minHeight: 68 }}
                              value={scene.narration}
                              onChange={(e) => updateScene(scene.id, { narration: e.target.value })}
                            />
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="label">Visual Scene Action (English)</label>
                            <textarea
                              className="textarea"
                              style={{ minHeight: 68 }}
                              value={scene.visualPrompt}
                              onChange={(e) => updateScene(scene.id, { visualPrompt: e.target.value })}
                            />
                          </div>
                        </div>

                        {expanded && (
                          <div className="field-row" style={{ marginTop: 10 }}>
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label className="label">Camera Movement</label>
                              <input
                                className="input"
                                value={scene.cameraMovement}
                                onChange={(e) => updateScene(scene.id, { cameraMovement: e.target.value })}
                              />
                            </div>
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label className="label">Lighting & Mood</label>
                              <input
                                className="input"
                                value={scene.lightingMood}
                                onChange={(e) => updateScene(scene.id, { lightingMood: e.target.value })}
                              />
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
