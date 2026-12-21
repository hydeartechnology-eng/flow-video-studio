import { useState } from 'react';
import { CheckCircle2, FolderOpen, KeyRound, Loader2, ShieldCheck, X, AlertCircle } from 'lucide-react';
import type { AppSettings, SystemHealth } from '../shared/types';
import { getStudioApi } from '../lib/studioApi';

interface SettingsModalProps {
  settings: AppSettings;
  health: SystemHealth | null;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, health, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>({ ...settings });
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiResult, setGeminiResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingFal, setTestingFal] = useState(false);
  const [falResult, setFalResult] = useState<{ ok: boolean; message: string } | null>(null);

  const api = getStudioApi();

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiResult(null);
    const res = await api.testGemini(draft);
    setGeminiResult(res);
    setTestingGemini(false);
  };

  const handleTestFal = async () => {
    setTestingFal(true);
    setFalResult(null);
    const res = await api.testFal(draft);
    setFalResult(res);
    setTestingFal(false);
  };

  const handlePickDir = async () => {
    const picked = await api.pickFile({ kind: 'directory' });
    if (picked?.filePath) {
      setDraft((d) => ({ ...d, defaultOutputDir: picked.filePath }));
    }
  };

  const handleSave = async () => {
    const saved = await api.saveSettings(draft);
    onSave(saved);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <KeyRound size={17} color="#f59e0b" />
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>
              API Keys & Studio Engine Settings
            </strong>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              display: 'flex',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              marginBottom: 18,
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldCheck size={18} color="#10b981" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              All API keys are stored locally on your PC inside <code style={{ fontFamily: 'var(--font-mono)' }}>settings.json</code>.
              Voiceovers use <strong>Free Edge TTS</strong> (no API key needed) and video merging runs locally with bundled <strong>FFmpeg</strong>.
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 14, padding: 15 }}>
            <div className="panel-header" style={{ marginBottom: 12 }}>
              <span className="panel-title">Google Gemini & Veo API</span>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={handleTestGemini}
                disabled={testingGemini}
              >
                {testingGemini ? <Loader2 size={12} className="spin" /> : null}
                <span>Test Key</span>
              </button>
            </div>

            <div className="field">
              <label className="label" htmlFor="input-gemini-key">
                <span>Gemini API Key (Story, Character Portraits & Veo Video)</span>
              </label>
              <input
                id="input-gemini-key"
                type="password"
                className="input mono-input"
                placeholder="AIzaSy..."
                value={draft.geminiApiKey}
                onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
              />
            </div>

            <div className="field-row-3">
              <div className="field">
                <label className="label" htmlFor="input-gemini-model">Story Model</label>
                <input
                  id="input-gemini-model"
                  className="input mono-input"
                  value={draft.geminiModel}
                  onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="input-veo-model">Video Model (Omni / Veo)</label>
                <input
                  id="input-veo-model"
                  className="input mono-input"
                  value={draft.veoModel}
                  onChange={(e) => setDraft({ ...draft, veoModel: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="input-imagen-model">Image Model (Nano Banana)</label>
                <input
                  id="input-imagen-model"
                  className="input mono-input"
                  value={draft.imagenModel}
                  onChange={(e) => setDraft({ ...draft, imagenModel: e.target.value })}
                />
              </div>
            </div>

            {geminiResult && (
              <div
                style={{
                  marginTop: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: geminiResult.ok ? '#6ee7b7' : '#fca5a5',
                }}
              >
                {geminiResult.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                <span>{geminiResult.message}</span>
              </div>
            )}
          </div>

          <div className="panel" style={{ marginBottom: 14, padding: 15 }}>
            <div className="panel-header" style={{ marginBottom: 12 }}>
              <span className="panel-title">Fal.ai API (Kling / Wan / Flux)</span>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={handleTestFal}
                disabled={testingFal}
              >
                {testingFal ? <Loader2 size={12} className="spin" /> : null}
                <span>Test Key</span>
              </button>
            </div>

            <div className="field">
              <label className="label" htmlFor="input-fal-key">Fal.ai API Key (Optional for Kling / Wan Video)</label>
              <input
                id="input-fal-key"
                type="password"
                className="input mono-input"
                placeholder="fal_..."
                value={draft.falApiKey}
                onChange={(e) => setDraft({ ...draft, falApiKey: e.target.value })}
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label className="label" htmlFor="input-fal-video">Kling Video Endpoint</label>
                <input
                  id="input-fal-video"
                  className="input mono-input"
                  value={draft.falVideoModel}
                  onChange={(e) => setDraft({ ...draft, falVideoModel: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="input-fal-img">Flux Portrait Endpoint</label>
                <input
                  id="input-fal-img"
                  className="input mono-input"
                  value={draft.falImageModel}
                  onChange={(e) => setDraft({ ...draft, falImageModel: e.target.value })}
                />
              </div>
            </div>

            {falResult && (
              <div
                style={{
                  marginTop: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: falResult.ok ? '#6ee7b7' : '#fca5a5',
                }}
              >
                {falResult.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                <span>{falResult.message}</span>
              </div>
            )}
          </div>

          <div className="panel" style={{ padding: 15 }}>
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <span className="panel-title">Local Storage & FFmpeg Engine</span>
              <span className={`badge ${health?.ffmpegAvailable ? 'badge-ok' : 'badge-danger'}`}>
                {health?.ffmpegAvailable ? 'FFmpeg Ready' : 'FFmpeg Missing'}
              </span>
            </div>
            <div className="field">
              <label className="label" htmlFor="input-out-dir">Default Export Output Folder</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="input-out-dir"
                  className="input mono-input"
                  value={draft.defaultOutputDir}
                  onChange={(e) => setDraft({ ...draft, defaultOutputDir: e.target.value })}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handlePickDir}>
                  <FolderOpen size={14} />
                  <span>Browse</span>
                </button>
              </div>
            </div>
            {health && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                Engine: {health.isElectron ? 'Electron Native Desktop' : 'Browser Preview'} · FFmpeg: {health.ffmpegPath}
              </div>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button id="btn-save-settings" type="button" className="btn btn-primary" onClick={handleSave}>
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
