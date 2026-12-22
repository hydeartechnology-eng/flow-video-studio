import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  Lock,
  Sparkles,
  Users,
  Film,
  Zap,
} from 'lucide-react';
import type { AspectRatio, FlowProject } from '../shared/types';
import {
  buildStep1CharsEnvPrompt,
  buildStep2ShotsPrompt,
  COMEDY_PRESET_STORY,
  DEMO_STEP1_OUTPUT,
  DEMO_STEP2_OUTPUT,
  parseStep1CharactersAndEnvs,
  parseStep2Shots,
} from '../lib/storyboardParser';

interface TabStoryboardProps {
  project: FlowProject;
  onUpdateProject: (patch: Partial<FlowProject>) => void;
  onNotify: (kind: 'ok' | 'error' | 'info', msg: string) => void;
  onNextTab: () => void;
}

export function TabStoryboard({
  project,
  onUpdateProject,
  onNotify,
  onNextTab,
}: TabStoryboardProps) {
  const [rightStep, setRightStep] = useState<1 | 2>(project.characters.length > 0 ? 2 : 1);

  const handleCopyStep1Prompt = async () => {
    if (!project.rawStoryInput.trim()) {
      onNotify('error', 'Pehle left box mein apni raw story paste karo (ya Load Preset dabao)!');
      return;
    }
    const prompt = buildStep1CharsEnvPrompt(project.rawStoryInput);
    await navigator.clipboard.writeText(prompt);
    setRightStep(1);
    onNotify('ok', 'Step 1 Prompt copied! Ab Gemini / ChatGPT mein paste karke output right box mein daalo.');
  };

  const handleCopyStep2Prompt = async () => {
    if (!project.rawStoryInput.trim()) {
      onNotify('error', 'Pehle left box mein apni story paste karo!');
      return;
    }
    const prompt = buildStep2ShotsPrompt(
      project.rawStoryInput,
      project.characters,
      project.environments,
      project.aspectRatio
    );
    await navigator.clipboard.writeText(prompt);
    setRightStep(2);
    onNotify('ok', 'Step 2 (10s Shots) Director Prompt copied! Gemini / ChatGPT mein run karke right box mein paste karo.');
  };

  const handleValidateStep1 = () => {
    if (!project.step1RawText.trim()) {
      onNotify('error', 'Right box mein Step 1 LLM output paste karo!');
      return;
    }
    const { characters, environments } = parseStep1CharactersAndEnvs(project.step1RawText);
    if (characters.length === 0) {
      onNotify('error', 'Koi CHARACTER: block nahi mila. Format check karo (CHARACTER: Name).');
      return;
    }
    onUpdateProject({ characters, environments });
    setRightStep(2);
    onNotify(
      'ok',
      `Locked ${characters.length} Characters & ${environments.length} Environments! Ab Step 2 (10s Script) copy karo.`
    );
  };

  const handleValidateStep2 = () => {
    if (!project.step2RawText.trim()) {
      onNotify('error', 'Right box mein Step 2 (10s Shots) output paste karo!');
      return;
    }
    const shots = parseStep2Shots(project.step2RawText, project.fictionalMandatePrefix);
    if (shots.length === 0) {
      onNotify('error', 'Koi SHOT_ID / PROMPT block nahi mila. Step 2 format check karo.');
      return;
    }
    onUpdateProject({ shots });
    onNotify('ok', `Parsed & locked ${shots.length} sequential 10s Google Flow shots!`);
  };

  const handleLoadFullDemo = () => {
    const { characters, environments } = parseStep1CharactersAndEnvs(DEMO_STEP1_OUTPUT);
    const shots = parseStep2Shots(DEMO_STEP2_OUTPUT, project.fictionalMandatePrefix);
    onUpdateProject({
      name: 'Agni Aur Lohe Ki Jung',
      rawStoryInput: COMEDY_PRESET_STORY,
      step1RawText: DEMO_STEP1_OUTPUT,
      step2RawText: DEMO_STEP2_OUTPUT,
      characters,
      environments,
      shots,
    });
    onNotify('ok', `Loaded full demo story (${characters.length} chars, ${environments.length} envs, ${shots.length} shots)!`);
  };

  const hasStory = project.rawStoryInput.trim().length > 10;
  const hasChars = project.characters.length > 0;
  const hasShots = project.shots.length > 0;

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        {/* Friendly 3-Step Visual Guide Banner */}
        <div className="guide-banner">
          <div className="guide-steps-inline">
            <span className={`guide-pill ${hasStory ? 'done' : 'active'}`}>
              {hasStory ? <CheckCircle2 size={13} /> : '1.'} Paste Story
            </span>
            <ArrowRight size={13} color="var(--text-muted)" />
            <span className={`guide-pill ${hasChars ? 'done' : hasStory ? 'active' : ''}`}>
              {hasChars ? <CheckCircle2 size={13} /> : '2.'} Lock Characters ({project.characters.length})
            </span>
            <ArrowRight size={13} color="var(--text-muted)" />
            <span className={`guide-pill ${hasShots ? 'done' : hasChars ? 'active' : ''}`}>
              {hasShots ? <CheckCircle2 size={13} /> : '3.'} Lock 10s Shots ({project.shots.length})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="seg-group" style={{ padding: 2 }}>
              {(
                [
                  { id: '16:9', label: '16:9 YouTube' },
                  { id: '9:16', label: '9:16 Reels' },
                  { id: '1:1', label: '1:1 Square' },
                ] as Array<{ id: AspectRatio; label: string }>
              ).map((ar) => (
                <button
                  key={ar.id}
                  type="button"
                  className={`seg-btn ${project.aspectRatio === ar.id ? 'active' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() =>
                    onUpdateProject({
                      aspectRatio: ar.id,
                      exportConfig: { ...project.exportConfig, aspectRatio: ar.id },
                    })
                  }
                >
                  {ar.label}
                </button>
              ))}
            </div>
            {hasChars && (
              <button id="btn-goto-tab2" type="button" className="btn btn-primary btn-sm" onClick={onNextTab}>
                <span>Next: Characters</span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>

        {/* 2-Pane Responsive Split */}
        <div className="storyboard-split">
          {/* LEFT: Raw Story Input */}
          <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="panel-header" style={{ marginBottom: 0 }}>
              <h2 className="panel-title">
                <Sparkles size={16} color="#f59e0b" />
                <span>1. Input Your Story (Raw Story Input)</span>
              </h2>
              <button
                id="btn-load-demo-preset"
                type="button"
                className="btn btn-primary btn-xs"
                onClick={handleLoadFullDemo}
                title="Load Vikram vs Agni-sarp full demo story, characters, and 10s shots"
              >
                <Zap size={12} />
                <span>Load Demo Story</span>
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Apni koi bhi story neeche paste karo (Gemini / ChatGPT / khud ki). Phir <strong>1. Copy Chars & Env</strong> dabao, Gemini mein paste karo, aur uska plain-text output right box mein daal kar lock karo — zero JSON errors!
            </p>

            <textarea
              id="input-raw-story"
              className="textarea"
              style={{ flex: 1, minHeight: 330, fontSize: 13 }}
              placeholder="Paste your Hindi, Hinglish, or English story here..."
              value={project.rawStoryInput}
              onChange={(e) => onUpdateProject({ rawStoryInput: e.target.value })}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                id="btn-copy-step1"
                type="button"
                className="btn btn-primary"
                onClick={handleCopyStep1Prompt}
              >
                <ClipboardCopy size={15} />
                <span>1. Copy Chars & Env</span>
              </button>
              <button
                id="btn-copy-step2"
                type="button"
                className={project.characters.length > 0 ? 'btn btn-primary' : 'btn btn-secondary'}
                onClick={handleCopyStep2Prompt}
              >
                <ClipboardCopy size={15} />
                <span>2. Copy 10s Script</span>
              </button>
            </div>

            <div
              style={{
                fontSize: 11.5,
                color: '#fcd34d',
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
                borderRadius: 7,
                padding: '8px 10px',
              }}
            >
              Step 1: Click <strong>1. Copy Chars & Env</strong> → run in Gemini/ChatGPT → paste output in Right box & Lock. Step 2: Click <strong>2. Copy 10s Script</strong> → paste shots & Lock.
            </div>
          </section>

          {/* RIGHT: Paste Step 1 (Chars & Envs) or Step 2 (10s Shots) */}
          <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="panel-header" style={{ marginBottom: 0 }}>
              <div className="seg-group" style={{ padding: 3 }}>
                <button
                  id="btn-right-step1"
                  type="button"
                  className={`seg-btn ${rightStep === 1 ? 'active' : ''}`}
                  onClick={() => setRightStep(1)}
                >
                  <Users size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />
                  Step 1: Chars & Envs ({project.characters.length})
                </button>
                <button
                  id="btn-right-step2"
                  type="button"
                  className={`seg-btn ${rightStep === 2 ? 'active' : ''}`}
                  onClick={() => setRightStep(2)}
                >
                  <Film size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />
                  Step 2: 10s Shots ({project.shots.length})
                </button>
              </div>
            </div>

            {rightStep === 1 ? (
              <>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Paste Step 1 output from Gemini / ChatGPT below to validate & lock Characters + Environments:
                </p>
                <textarea
                  id="input-step1-output"
                  className="textarea mono-input"
                  style={{ flex: 1, minHeight: 330 }}
                  placeholder={`--- CHARACTERS ---\nCHARACTER: Vikram\nROLE: Protagonist\nVOICE: Puck\nDESC: Courageous young warrior...\nTURNAROUND: A 4-view multi-angle turnaround sheet...\n\n--- ENVIRONMENTS ---\nENVIRONMENT: Surya-pur Village\nDESC: ...`}
                  value={project.step1RawText}
                  onChange={(e) => onUpdateProject({ step1RawText: e.target.value })}
                />
                <button
                  id="btn-validate-step1"
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={handleValidateStep1}
                >
                  <Lock size={15} />
                  <span>1. Validate & Lock Characters (Step 1)</span>
                </button>
              </>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Paste Step 2 (10-second shots) output below — every shot automatically receives your Creative Storytelling Mandate prefix:
                </p>
                <textarea
                  id="input-step2-output"
                  className="textarea mono-input"
                  style={{ flex: 1, minHeight: 330 }}
                  placeholder={`--- SHOT ---\nSHOT_ID: S01_SH01\nTITLE: Dawn Over Village\nDURATION: 10\nCHARS: Vikram, Agni-sarp\nSPEAKER: Narrator\nDIALOGUE: Bahut samay pehle...\nPROMPT: Wide cinematic aerial shot...`}
                  value={project.step2RawText}
                  onChange={(e) => onUpdateProject({ step2RawText: e.target.value })}
                />
                <button
                  id="btn-validate-step2"
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={handleValidateStep2}
                >
                  <Lock size={15} />
                  <span>2. Validate & Lock 10s Shots (Step 2)</span>
                </button>
              </>
            )}
          </section>
        </div>

        {/* Parsed Preview Summary */}
        {project.shots.length > 0 && (
          <section className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <h2 className="panel-title">Locked Storyboard Shots ({project.shots.length})</h2>
              <span className="panel-subtitle">Ready for Tab 2 Character Studio & Tab 4 Google Flow Video Engine</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10 }}>
              {project.shots.map((s) => (
                <div
                  key={s.id}
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="scene-index-tag">{s.id}</span>
                    <span className="badge badge-neutral">{s.durationSec}s · {s.speaker}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{s.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    "{s.dialogue.slice(0, 95)}{s.dialogue.length > 95 ? '...' : ''}"
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {s.characterNames.map((cn) => (
                      <span key={cn} className="badge badge-info">@{cn}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
