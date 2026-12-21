import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  Plus,
  Square,
  Terminal,
  Trash2,
  UploadCloud,
  UserRound,
  Volume2,
} from 'lucide-react';
import type {
  BridgeStatus,
  EngineLogEntry,
  FlowCharacter,
  FlowProject,
  FlowVoiceName,
} from '../shared/types';

interface TabCharactersProps {
  project: FlowProject;
  bridgeStatus: BridgeStatus | null;
  logs: EngineLogEntry[];
  isRunning: boolean;
  isPaused: boolean;
  onUpdateProject: (patch: Partial<FlowProject>) => void;
  onRunAllCharacters: () => Promise<void>;
  onRunSingleCharacter: (charId: string) => Promise<void>;
  onPauseToggle: () => Promise<void>;
  onStopEngine: () => Promise<void>;
  onSaveToLibrary: (char: FlowCharacter) => Promise<void>;
  onNextTab: () => void;
}

const VOICES: FlowVoiceName[] = [
  'Puck',
  'Fenrir',
  'Charon',
  'Kore',
  'Aoede',
  'Achernar',
  'Orus',
  'Zephyr',
];

export function TabCharacters({
  project,
  bridgeStatus,
  logs,
  isRunning,
  isPaused,
  onUpdateProject,
  onRunAllCharacters,
  onRunSingleCharacter,
  onPauseToggle,
  onStopEngine,
  onSaveToLibrary,
  onNextTab,
}: TabCharactersProps) {
  const [selectedId, setSelectedId] = useState<string | null>(project.characters[0]?.id || null);
  const activeChar =
    project.characters.find((c) => c.id === selectedId) || project.characters[0] || null;

  const updateChar = (charId: string, patch: Partial<FlowCharacter>) => {
    onUpdateProject({
      characters: project.characters.map((c) => (c.id === charId ? { ...c, ...patch } : c)),
    });
  };

  const addCharacter = () => {
    const idx = project.characters.length + 1;
    const next: FlowCharacter = {
      id: `char_${Date.now()}`,
      name: `Character ${idx}`,
      role: 'Supporting',
      isNarrator: false,
      voice: 'Puck',
      voicePerformance: 'Clear cinematic delivery',
      sampleDialogue: 'Hello, ready for the scene.',
      description: 'Distinct character traits and appearance',
      turnaroundPrompt:
        'A 4-view multi-angle character turnaround reference sheet: front-facing, 3/4 view, side profile, and back view on a clean white studio background.',
      portraitCached: false,
      bodyCached: false,
      flowSynced: false,
      status: 'idle',
    };
    onUpdateProject({ characters: [...project.characters, next] });
    setSelectedId(next.id);
  };

  const removeChar = (charId: string) => {
    onUpdateProject({ characters: project.characters.filter((c) => c.id !== charId) });
  };

  const doneCount = project.characters.filter((c) => c.status === 'ready' || c.flowSynced).length;
  const pct = project.characters.length > 0 ? Math.round((doneCount / project.characters.length) * 100) : 0;
  const charLogs = logs.filter((l) => l.scope === 'character' || l.scope === 'bridge');

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        {/* Top Action Bar */}
        <div
          className="panel"
          style={{
            padding: '14px 18px',
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 className="stage-heading" style={{ fontSize: 18 }}>
              Character Diffusion Studio (Google Flow Autonomous Creator)
            </h1>
            <p className="stage-sub" style={{ fontSize: 12.5 }}>
              Google Flow Character Studio mein Name, Voice, Portrait aur 4-View Body turnaround auto-create karta hai (Narrator ko auto-skip karke credits bachata hai).
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addCharacter}>
              <Plus size={14} />
              <span>Add Char</span>
            </button>
            <button
              id="btn-start-chars"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isRunning || project.characters.length === 0}
              onClick={onRunAllCharacters}
            >
              {isRunning ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
              <span>{isRunning ? 'Running on Flow...' : 'Create All on Google Flow'}</span>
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
            <button type="button" className="btn btn-secondary btn-sm" onClick={onNextTab}>
              <span>Video Engine</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              Progress: {pct}% ({doneCount}/{project.characters.length} characters)
            </span>
            <span style={{ color: bridgeStatus?.extensionConnected ? '#6ee7b7' : '#fcd34d', fontSize: 12 }}>
              {bridgeStatus?.extensionConnected
                ? `Target Flow Tab: ${bridgeStatus.activeFlowTabUrl || 'Ready'}`
                : 'Connect Chrome Extension in Tab 6 to automate Google Flow'}
            </span>
          </div>
          <div className="progress-track">
            <div className={`progress-fill ${pct === 100 ? 'ok' : ''}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr 380px', gap: 16, alignItems: 'start' }}>
          {/* LEFT: Characters List */}
          <section className="panel" style={{ padding: 14 }}>
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <h2 className="panel-title">Characters List ({project.characters.length})</h2>
            </div>

            {project.characters.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', fontSize: 12.5 }}>
                Tab 1 mein Step 1 Characters Lock karo ya Add Char dabao.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {project.characters.map((c) => {
                  const selected = activeChar?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`project-list-item ${selected ? 'active' : ''}`}
                      style={{ marginBottom: 0 }}
                      onClick={() => setSelectedId(c.id)}
                    >
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 8,
                            background: selected ? 'var(--accent)' : 'var(--bg-surface-2)',
                            color: selected ? 'var(--accent-ink)' : 'var(--text-primary)',
                            display: 'grid',
                            placeItems: 'center',
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {c.name[0]?.toUpperCase() || '?'}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: 13.5 }}>{c.name}</strong>
                            <span className="badge badge-info">
                              <Volume2 size={10} /> {c.voice}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: 'var(--text-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 185,
                            }}
                          >
                            {c.isNarrator ? 'Voice-Over Only (Auto-Skip Body)' : c.description}
                          </div>
                        </div>
                      </div>
                      {c.status === 'creating' ? (
                        <Loader2 size={14} color="#f59e0b" className="spin" />
                      ) : c.flowSynced || c.status === 'ready' ? (
                        <CheckCircle2 size={15} color="#10b981" />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* CENTER: Selected Character Editor */}
          <section className="panel">
            {!activeChar ? (
              <div className="empty-state" style={{ border: 'none', padding: 30 }}>
                <UserRound size={32} color="#f59e0b" />
                <h3>Select a Character</h3>
                <p style={{ fontSize: 13 }}>Left list se character choose karo.</p>
              </div>
            ) : (
              <>
                <div className="panel-header">
                  <h2 className="panel-title">
                    <span>{activeChar.name}</span>
                    {activeChar.isNarrator && <span className="badge badge-gold">Narrator (Credit Saver)</span>}
                  </h2>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => onSaveToLibrary(activeChar)}
                    >
                      <UploadCloud size={12} />
                      <span>Save to Global Library</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={isRunning}
                      onClick={() => onRunSingleCharacter(activeChar.id)}
                    >
                      <Play size={12} />
                      <span>Create on Flow</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => removeChar(activeChar.id)}
                    >
                      <Trash2 size={13} color="#ef4444" />
                    </button>
                  </div>
                </div>

                <div className="field-row">
                  <div className="field">
                    <label className="label">Character Name</label>
                    <input
                      className="input"
                      value={activeChar.name}
                      onChange={(e) => updateChar(activeChar.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Google Flow Voice</label>
                    <select
                      className="select"
                      value={activeChar.voice}
                      onChange={(e) => updateChar(activeChar.id, { voice: e.target.value as FlowVoiceName })}
                    >
                      {VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="toggle-row" style={{ marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>Voice-Over Narrator Only</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Auto-skips 4-View Body generation on Flow to save credits
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch ${activeChar.isNarrator ? 'on' : ''}`}
                    onClick={() => updateChar(activeChar.id, { isNarrator: !activeChar.isNarrator })}
                  />
                </div>

                <div className="field">
                  <label className="label">Character Info (How character acts)</label>
                  <input
                    className="input"
                    value={activeChar.description}
                    onChange={(e) => updateChar(activeChar.id, { description: e.target.value })}
                  />
                </div>

                <div className="field-row">
                  <div className="field">
                    <label className="label">Sample Dialogue (Voice Preview)</label>
                    <input
                      className="input"
                      value={activeChar.sampleDialogue}
                      onChange={(e) => updateChar(activeChar.id, { sampleDialogue: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Voice Performance Direction</label>
                    <input
                      className="input"
                      value={activeChar.voicePerformance}
                      onChange={(e) => updateChar(activeChar.id, { voicePerformance: e.target.value })}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="label">4-View Multi-Angle Turnaround Prompt (Sent to Nano Banana 3 in Flow)</label>
                  <textarea
                    className="textarea mono-input"
                    style={{ minHeight: 115 }}
                    value={activeChar.turnaroundPrompt}
                    onChange={(e) => updateChar(activeChar.id, { turnaroundPrompt: e.target.value })}
                  />
                </div>

                {activeChar.error && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: 'var(--danger-soft)',
                      color: '#fca5a5',
                      fontSize: 12,
                    }}
                  >
                    {activeChar.error}
                  </div>
                )}
              </>
            )}
          </section>

          {/* RIGHT: Live Engine Logs */}
          <section className="panel" style={{ padding: 14 }}>
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <h2 className="panel-title">
                <Terminal size={14} color="#10b981" />
                <span>Live Engine Logs</span>
              </h2>
              <span className="badge badge-neutral">{charLogs.length} entries</span>
            </div>
            <div className="log-console" style={{ maxHeight: 420, minHeight: 340, marginTop: 0 }}>
              {charLogs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>
                  Waiting to start Character Studio automation...
                </div>
              ) : (
                charLogs.map((l) => (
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
