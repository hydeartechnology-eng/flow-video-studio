import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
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
  const connected = Boolean(bridgeStatus?.extensionConnected);

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Google Flow Automation Hub & Chrome Extension</h1>
            <p className="stage-sub">
              Apne Chrome browser mein bundled <strong>Flow Video Studio Connector</strong> extension load karo — phir yeh app aapke open Google Flow tab ko directly automate karega (bina kisi paid API key ke!).
            </p>
          </div>
          <div className="stage-actions">
            <button type="button" className="btn btn-secondary" onClick={onRefreshBridge}>
              <RefreshCw size={15} />
              <span>Check Connection</span>
            </button>
            <button id="btn-open-ext-folder" type="button" className="btn btn-primary" onClick={onOpenExtensionFolder}>
              <FolderOpen size={15} />
              <span>Open Chrome Extension Folder</span>
            </button>
          </div>
        </div>

        <div className="split-2">
          {/* LEFT: Live Bridge Diagnostics */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Puzzle size={16} color="#f59e0b" />
                <span>Live Bridge Diagnostics</span>
              </h2>
              <span className={`badge ${connected ? 'badge-ok' : 'badge-gold'}`}>
                {connected ? 'Connected' : 'Waiting for Chrome'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Local Desktop Bridge Server</div>
                  <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    http://127.0.0.1:{bridgeStatus?.bridgePort || settings.bridgePort}
                  </div>
                </div>
                <span className={`badge ${bridgeStatus?.bridgeListening ? 'badge-ok' : 'badge-danger'}`}>
                  {bridgeStatus?.bridgeListening ? 'Listening' : 'Stopped'}
                </span>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Chrome Extension Heartbeat</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {connected
                      ? 'Flow Video Studio Connector is active'
                      : 'Install & enable extension in chrome://extensions'}
                  </div>
                </div>
                {connected ? <CheckCircle2 size={18} color="#10b981" /> : <AlertCircle size={18} color="#f59e0b" />}
              </div>

              <div className="toggle-row">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Active Google Flow Tab</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: 260,
                    }}
                  >
                    {bridgeStatus?.activeFlowTabUrl || 'No flow.google.com/project/... tab detected'}
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-xs" onClick={onOpenFlowWebsite}>
                  <ExternalLink size={12} />
                  <span>Open Flow</span>
                </button>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Bundled FFmpeg Engine</div>
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    {health?.ffmpegAvailable ? 'Ready (Clip Merger & Moving Watermark)' : 'Unavailable'}
                  </div>
                </div>
                <span className={`badge ${health?.ffmpegAvailable ? 'badge-ok' : 'badge-danger'}`}>
                  {health?.ffmpegAvailable ? 'Ready' : 'Missing'}
                </span>
              </div>
            </div>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="field-row">
                <div className="field">
                  <label className="label">Default Download Quality</label>
                  <select
                    className="select"
                    value={settings.downloadQuality}
                    onChange={(e) =>
                      onSaveSettings({ downloadQuality: e.target.value as '720p' | '1080p' })
                    }
                  >
                    <option value="1080p">1080p (Upscaled HD)</option>
                    <option value="720p">720p (Original Fast)</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label">Shot Render Timeout (sec)</label>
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
            </div>
          </section>

          {/* RIGHT: 1-Time Chrome Extension Setup Guide */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <ShieldCheck size={16} color="#10b981" />
                <span>One-Time Chrome Extension Setup (1 Minute)</span>
              </h2>
            </div>

            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Click "Open Chrome Extension Folder"</strong> (upar right button). Windows Explorer mein bundled{' '}
                <code style={{ fontFamily: 'var(--font-mono)', color: '#fcd34d' }}>chrome-extension</code> folder khul jayega.
                {health?.extensionDir && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Path: {health.extensionDir}
                  </div>
                )}
              </li>
              <li>
                Apne Google Chrome browser mein address bar par jao:{' '}
                <code style={{ fontFamily: 'var(--font-mono)', color: '#7dd3fc' }}>chrome://extensions</code>
              </li>
              <li>
                Top-right mein <strong>Developer mode</strong> toggle ko <strong>ON</strong> karo.
              </li>
              <li>
                Top-left mein <strong>Load unpacked</strong> par click karo aur step 1 wala{' '}
                <code style={{ fontFamily: 'var(--font-mono)', color: '#fcd34d' }}>chrome-extension</code> folder select karo.
              </li>
              <li>
                Chrome mein apna Google Flow project kholo:{' '}
                <code style={{ fontFamily: 'var(--font-mono)', color: '#7dd3fc' }}>https://flow.google.com/project/...</code>
              </li>
              <li>
                2 second ke andar upar top-bar par green pill{' '}
                <span className="badge badge-ok">Bridge & Chrome Ready</span> glow ho jayegi — ab aap unlimited autonomous Characters & Videos generate kar sakte ho (0 trial limit, 0 API billing)!
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
