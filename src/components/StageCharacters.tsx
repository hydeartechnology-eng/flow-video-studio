import {
  ArrowRight,
  Lock,
  Unlock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  Loader2,
  Dices,
} from 'lucide-react';
import type { CharacterProfile, StoryProject } from '../shared/types';
import { buildCharacterDNA } from '../lib/promptCompiler';

interface StageCharactersProps {
  project: StoryProject;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onGeneratePortrait: (charId: string) => Promise<void>;
  onUploadPortrait: (charId: string) => Promise<void>;
  onGenerateAllPortraits: () => Promise<void>;
  onNextStage: () => void;
}

export function StageCharacters({
  project,
  onUpdateProject,
  onGeneratePortrait,
  onUploadPortrait,
  onGenerateAllPortraits,
  onNextStage,
}: StageCharactersProps) {
  const updateCharacter = (charId: string, patch: Partial<CharacterProfile>, rebuildDNA = false) => {
    onUpdateProject({
      characters: project.characters.map((c) => {
        if (c.id !== charId) return c;
        const next = { ...c, ...patch };
        if (rebuildDNA) {
          next.lockedPromptDNA = buildCharacterDNA(next);
        }
        return next;
      }),
    });
  };

  const addCharacter = () => {
    const base = {
      name: `Character ${project.characters.length + 1}`,
      ageAppearance: '26-year-old adult, confident posture',
      faceAndHair: 'expressive dark eyes, neat dark hair',
      outfitAndColors: 'charcoal jacket over warm cream shirt',
      distinctiveTraits: 'minimalist wristwatch',
    };
    const next: CharacterProfile = {
      id: `char_${Math.random().toString(36).slice(2, 10)}`,
      role: 'Supporting',
      ...base,
      lockedPromptDNA: buildCharacterDNA(base),
      consistencyLocked: true,
      seed: 100000 + Math.floor(Math.random() * 899999),
      status: 'idle',
    };
    onUpdateProject({ characters: [...project.characters, next] });
  };

  const removeCharacter = (charId: string) => {
    onUpdateProject({
      characters: project.characters.filter((c) => c.id !== charId),
      scenes: project.scenes.map((s) => ({
        ...s,
        characterIds: s.characterIds.filter((id) => id !== charId),
      })),
    });
  };

  const anyGenerating = project.characters.some((c) => c.status === 'generating');

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Character Consistency Vault</h1>
            <p className="stage-sub">
              Har character ka <strong>Locked Identity DNA</strong> aur <strong>Reference Portrait</strong> set karo — yahi exact details aur reference image har scene ke Veo / Kling / Imagen prompt mein auto-inject hoti hain.
            </p>
          </div>
          <div className="stage-actions">
            <button type="button" className="btn btn-secondary" onClick={addCharacter}>
              <Plus size={15} />
              <span>Add Character</span>
            </button>
            {project.characters.length > 0 && (
              <button
                id="btn-gen-all-portraits"
                type="button"
                className="btn btn-secondary"
                disabled={anyGenerating}
                onClick={onGenerateAllPortraits}
              >
                {anyGenerating ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                <span>Generate All Reference Sheets</span>
              </button>
            )}
            <button id="btn-goto-scenes" type="button" className="btn btn-primary" onClick={onNextStage}>
              <span>Scenes & Video Clips</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {project.characters.length === 0 ? (
          <div className="empty-state">
            <UserRound size={36} color="#f59e0b" />
            <h3>No Characters in Vault</h3>
            <p style={{ maxWidth: 440, margin: '0 auto 16px', fontSize: 13.5 }}>
              Stage 1 mein Story generate karo taaki characters auto-extract ho jayein, ya abhi manually ek character add karo.
            </p>
            <button type="button" className="btn btn-primary" onClick={addCharacter}>
              <Plus size={15} />
              <span>Create First Character</span>
            </button>
          </div>
        ) : (
          <div className="char-grid">
            {project.characters.map((char) => {
              const sceneNumbers = project.scenes
                .map((s, idx) => (s.characterIds.includes(char.id) ? idx + 1 : null))
                .filter((n): n is number => n !== null);

              return (
                <article key={char.id} className="char-card">
                  <div className="char-card-head">
                    <div className="char-portrait-box">
                      {char.referenceImageUrl ? (
                        <img src={char.referenceImageUrl} alt={`${char.name} reference sheet`} />
                      ) : (
                        <div className="char-portrait-empty">
                          <UserRound size={28} />
                          <span>No Ref Image</span>
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                        <input
                          className="input"
                          style={{ fontWeight: 700, fontSize: 15, padding: '6px 10px' }}
                          value={char.name}
                          onChange={(e) => updateCharacter(char.id, { name: e.target.value }, true)}
                        />
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          title="Delete character"
                          onClick={() => removeCharacter(char.id)}
                        >
                          <Trash2 size={14} color="#ef4444" />
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                        <span className="badge badge-neutral">{char.role}</span>
                        <span className={`badge ${char.consistencyLocked ? 'badge-ok' : 'badge-neutral'}`}>
                          {char.consistencyLocked ? <Lock size={11} /> : <Unlock size={11} />}
                          {char.consistencyLocked ? 'DNA Locked' : 'Unlocked'}
                        </span>
                        <span className="badge badge-info">
                          Scenes: {sceneNumbers.length > 0 ? sceneNumbers.map((n) => `#${n}`).join(', ') : 'None'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          disabled={char.status === 'generating'}
                          onClick={() => onGeneratePortrait(char.id)}
                        >
                          {char.status === 'generating' ? (
                            <Loader2 size={12} className="spin" />
                          ) : (
                            <Sparkles size={12} />
                          )}
                          <span>AI Reference Sheet</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => onUploadPortrait(char.id)}
                        >
                          <Upload size={12} />
                          <span>Upload Photo</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {char.error && (
                    <div
                      style={{
                        fontSize: 12,
                        color: '#fca5a5',
                        background: 'var(--danger-soft)',
                        padding: '8px 10px',
                        borderRadius: 6,
                      }}
                    >
                      {char.error}
                    </div>
                  )}

                  <div className="field-row">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label">Age & Build</label>
                      <input
                        className="input"
                        value={char.ageAppearance}
                        onChange={(e) => updateCharacter(char.id, { ageAppearance: e.target.value }, true)}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label">
                        <span>Consistency Seed</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ padding: '1px 5px' }}
                          onClick={() =>
                            updateCharacter(char.id, { seed: 100000 + Math.floor(Math.random() * 899999) })
                          }
                          title="Randomize seed"
                        >
                          <Dices size={12} />
                        </button>
                      </label>
                      <input
                        type="number"
                        className="input mono-input"
                        value={char.seed}
                        onChange={(e) => updateCharacter(char.id, { seed: Number(e.target.value) || 100000 })}
                      />
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label">Face, Skin Tone & Hairstyle</label>
                    <input
                      className="input"
                      value={char.faceAndHair}
                      onChange={(e) => updateCharacter(char.id, { faceAndHair: e.target.value }, true)}
                    />
                  </div>

                  <div className="field-row">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label">Locked Wardrobe & Colors</label>
                      <input
                        className="input"
                        value={char.outfitAndColors}
                        onChange={(e) => updateCharacter(char.id, { outfitAndColors: e.target.value }, true)}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label">Signature Traits / Accessories</label>
                      <input
                        className="input"
                        value={char.distinctiveTraits}
                        onChange={(e) => updateCharacter(char.id, { distinctiveTraits: e.target.value }, true)}
                      />
                    </div>
                  </div>

                  <div className="dna-box">
                    <div className="dna-header">
                      <span>LOCKED IDENTITY DNA (AUTO-INJECTED IN SCENES)</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          title="Rebuild DNA from fields"
                          onClick={() =>
                            updateCharacter(char.id, { lockedPromptDNA: buildCharacterDNA(char) })
                          }
                        >
                          <RefreshCw size={11} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            updateCharacter(char.id, { consistencyLocked: !char.consistencyLocked })
                          }
                        >
                          {char.consistencyLocked ? <Lock size={11} color="#10b981" /> : <Unlock size={11} />}
                        </button>
                      </div>
                    </div>
                    <textarea
                      className="textarea mono-input"
                      style={{ minHeight: 58, fontSize: 11.5 }}
                      value={char.lockedPromptDNA}
                      onChange={(e) => updateCharacter(char.id, { lockedPromptDNA: e.target.value })}
                    />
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
