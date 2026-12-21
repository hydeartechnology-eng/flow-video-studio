import {
  Clapperboard,
  FolderOpen,
  FileText,
  Users,
  UploadCloud,
  Film,
  Scissors,
  Puzzle,
  ChevronDown,
  RefreshCw,
} from 'lucide-react';
import type { BridgeStatus, FlowProject, StudioTab } from '../shared/types';

interface TitleBarProps {
  project: FlowProject;
  activeTab: StudioTab;
  bridgeStatus: BridgeStatus | null;
  onSelectTab: (tab: StudioTab) => void;
  onOpenProjects: () => void;
  onRefreshBridge: () => void;
}

const TABS: Array<{ id: StudioTab; label: string; icon: typeof FileText }> = [
  { id: 'storyboard', label: '1. Master Prompt & Storyboard', icon: FileText },
  { id: 'characters', label: '2. Character Diffusion Studio', icon: Users },
  { id: 'library', label: '3. Character Library & Uploader', icon: UploadCloud },
  { id: 'engine', label: '4. Video Generation Engine', icon: Film },
  { id: 'editor', label: '5. Flow Editor', icon: Scissors },
  { id: 'hub', label: '6. Google Flow Automation Hub', icon: Puzzle },
];

export function TitleBar({
  project,
  activeTab,
  bridgeStatus,
  onSelectTab,
  onOpenProjects,
  onRefreshBridge,
}: TitleBarProps) {
  const ready = Boolean(bridgeStatus?.bridgeListening && bridgeStatus?.extensionConnected);

  return (
    <header style={{ background: 'var(--bg-panel)', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0 }}>
      {/* Top Row */}
      <div className="studio-topbar" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="brand-group" style={{ minWidth: 260 }}>
          <div className="brand-mark" aria-hidden="true">
            <Clapperboard size={18} strokeWidth={2.4} />
          </div>
          <div className="brand-meta">
            <span className="brand-title">Flow Video Studio</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Storyboard · Autonomous Google Flow Automation · Clip Merger
            </span>
          </div>
        </div>

        <button
          id="btn-open-projects"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onOpenProjects}
          title="Switch or create story project"
        >
          <FolderOpen size={14} color="#f59e0b" />
          <span style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {project.name}
          </span>
          <ChevronDown size={13} />
        </button>

        <div className="topbar-actions" style={{ minWidth: 'auto', gap: 8 }}>
          <button
            id="btn-bridge-status"
            type="button"
            className="status-chip"
            style={{
              cursor: 'pointer',
              borderColor: ready ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-default)',
              color: ready ? '#6ee7b7' : 'var(--text-secondary)',
            }}
            onClick={() => {
              onRefreshBridge();
              onSelectTab('hub');
            }}
            title={
              ready
                ? `Connected to ${bridgeStatus?.activeFlowTabUrl || 'Chrome'}`
                : 'Open Tab 6 to connect Chrome Extension'
            }
          >
            <span className={`status-dot ${ready ? 'ok' : 'warn'}`} />
            <span>{ready ? 'Bridge & Chrome Ready' : 'Extension Offline'}</span>
            <RefreshCw size={11} />
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onSelectTab('editor')}
          >
            <Scissors size={13} color="#38bdf8" />
            <span>Flow Editor</span>
          </button>
        </div>
      </div>

      {/* 6-Tab Navigation Strip */}
      <nav
        aria-label="Google Flow Studio workflow"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '6px 14px',
          overflowX: 'auto',
          background: '#0f1116',
        }}
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              className={`stage-tab ${active ? 'active' : ''}`}
              style={
                active
                  ? {
                      borderColor: 'var(--accent-border)',
                      color: '#fcd34d',
                    }
                  : undefined
              }
              onClick={() => onSelectTab(t.id)}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
