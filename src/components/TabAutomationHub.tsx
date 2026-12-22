import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FolderOpen,
  Puzzle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AppSettings, BridgeStatus, SystemHealth } from '../shared/types';

interface TabAutomationHubProps {
  bridgeStatus: BridgeStatus | null;
  settings: AppSettings;
  health: SystemHealth | null;
  onRefreshBridge: () => Promise<void>;
  onOpenExtensionFolder: () => Promise<void>;
  onOpenFlowWebsite: () => Promise<void>;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export function TabAutomationHub({
  bridgeStatus,
  settings,
  health,
  onRefreshBridge,
  onOpenExtensionFolder,
  onOpenFlowWebsite,
  onSaveSettings,
}: TabAutomationHubProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const connected = Boolean(bridgeStatus?.extensionConnected);

  const handleCopyExtUrl = async () => {
    try {
      await navigator.clipboard.writeText('chrome://extensions');
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        {/* Friendly Status Banner */}
        <div className={`notice-banner ${connected ? 'ok' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {connected ? <CheckCircle2 size={18} color="#10b981" /> : <Puzzle size={18} color="#f59e0b" />}
            <div>
              <strong>
                {connected
                  ? 'Chrome Extension Connected — Ready for Auto Generation!'
                  : 'Sirf 1 Minute Setup: Chrome Extension Connect Karein'}
              </strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {connected
                  ? 'Ab aap bina kisi API key ya trial limit ke Tab 2 (Characters) aur Tab 4 (Generate Videos) chala sakte hain.'
                  : 'Neeche diye gaye 3 simple steps follow karein — phir app aapke Google Flow tab ko khud automate karega.'}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshBridge}>
            <RefreshCw size={14} />
            <span>Refresh Status</span>
          </button>
        </div>

        <div className="split-2-wide">
          {/* LEFT: 3-Step Visual Setup Wizard */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <ShieldCheck size={16} color="#10b981" />
                <span>3-Step Quick Setup (Sirf Ek Baar)</span>
              </h2>
              <span className="badge badge-gold">0 API Key · 0 Trial Limit</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Step 1 */}
              <div className="wizard-step-card">
                <span className={`wizard-step-num ${connected ? 'done' : ''}`}>
                  {connected ? <Check size={14} /> : '1'}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                    Extension Folder Kholein
                  </div>
                  <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Button par click karte hi Windows Explorer mein bundled{' '}
                    <code style={{ fontFamily: 'var(--font-mono)', color: '#fcd34d' }}>chrome-extension</code> folder khul jayega.
                  </p>
                  <button
                    id="btn-open-ext-folder"
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onOpenExtensionFolder}
                  >
                    <FolderOpen size={14} />
                    <span>Open Chrome Extension Folder</span>
                  </button>
                  {health?.extensionDir && (
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        marginTop: 7,
                        wordBreak: 'break-all',
                      }}
                    >
                      {health.extensionDir}
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2 */}
              <div className="wizard-step-card">
                <span className={`wizard-step-num ${connected ? 'done' : ''}`}>
                  {connected ? <Check size={14} /> : '2'}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                    Chrome mein "Load unpacked" Karein
                  </div>
                  <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Chrome ke address bar mein <code style={{ fontFamily: 'var(--font-mono)', color: '#7dd3fc' }}>chrome://extensions</code> kholein → top-right <strong>Developer mode ON</strong> karein → <strong>Load unpacked</strong> dabakar Step 1 wala folder select karein.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyExtUrl}>
                    {copiedUrl ? <Check size={14} color="#10b981" /> : <ClipboardCopy size={14} />}
                    <span>{copiedUrl ? 'Copied chrome://extensions!' : 'Copy chrome://extensions'}</span>
                  </button>
                </div>
              </div>

              {/* Step 3 */}
              <div className="wizard-step-card">
                <span className={`wizard-step-num ${connected ? 'done' : ''}`}>
                  {connected ? <Check size={14} /> : '3'}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                    Apna Google Flow Project Open Karein
                  </div>
                  <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Apne logged-in Chrome mein Google Flow open rakhein. 2 second mein upar status green{' '}
                    <span className="badge badge-ok">Chrome Connected</span> ho jayega!
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFlowWebsite}>
                    <ExternalLink size={14} />
                    <span>Open flow.google.com</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT: Live System Health & Preferences */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Puzzle size={16} color="#f59e0b" />
                <span>System Status</span>
              </h2>
              <span className={`badge ${connected ? 'badge-ok' : 'badge-gold'}`}>
                {connected ? 'Online' : 'Waiting'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Desktop Bridge</div>
                  <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    127.0.0.1:{bridgeStatus?.bridgePort || settings.bridgePort}
                  </div>
                </div>
                <span className={`badge ${bridgeStatus?.bridgeListening ? 'badge-ok' : 'badge-danger'}`}>
                  {bridgeStatus?.bridgeListening ? 'Running' : 'Stopped'}
                </span>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Chrome Extension</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {connected ? 'Active heartbeat' : 'Not loaded yet'}
                  </div>
                </div>
                {connected ? <CheckCircle2 size={18} color="#10b981" /> : <AlertCircle size={18} color="#f59e0b" />}
              </div>

              <div className="toggle-row">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Google Flow Tab</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: 210,
                    }}
                  >
                    {bridgeStatus?.activeFlowTabUrl || 'Open flow.google.com'}
                  </div>
                </div>
                <span className={`badge ${bridgeStatus?.activeFlowTabUrl ? 'badge-ok' : 'badge-neutral'}`}>
                  {bridgeStatus?.activeFlowTabUrl ? 'Detected' : 'Idle'}
                </span>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Bundled FFmpeg</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Video Merger &amp; Watermark
                  </div>
                </div>
                <span className={`badge ${health?.ffmpegAvailable ? 'badge-ok' : 'badge-danger'}`}>
                  {health?.ffmpegAvailable ? 'Ready' : 'Missing'}
                </span>
              </div>
            </div>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="field">
                <label className="label">Default Download Quality</label>
                <select
                  className="select"
                  value={settings.downloadQuality}
                  onChange={(e) =>
                    onSaveSettings({ downloadQuality: e.target.value as '720p' | '1080p' })
                  }
                >
                  <option value="1080p">1080p HD (Recommended)</option>
                  <option value="720p">720p Fast</option>
                </select>
              </div>
              <div className="field">
                <label className="label">Max Wait Per Clip (seconds)</label>
                <input
                  type="number"
                  min={120}
                  max={600}
                  className="input mono-input"
                  value={settings.shotTimeoutSec}
                  onChange={(e) =>
                    onSaveSettings({ shotTimeoutSec: Math.max(120, Number(e.target.value) || 300) })
                  }
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
