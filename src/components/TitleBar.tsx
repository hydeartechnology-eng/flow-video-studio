import {
  Check,
  ChevronDown,
  Clapperboard,
  FileText,
  Film,
  FolderOpen,
  Puzzle,
  RefreshCw,
  Scissors,
  UploadCloud,
  Users,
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

const TABS: Array<{ id: StudioTab; num: string; label: string; hint: string; icon: typeof FileText }> = [
  { id: 'storyboard', num: '1', label: 'Story & Script', hint: 'Paste story & parse 10s shots', icon: FileText },
  { id: 'characters', num: '2', label: 'Characters', hint: 'Voices & 4-view reference sheets', icon: Users },
  { id: 'library', num: '3', label: 'Saved Library', hint: 'Reuse characters across stories', icon: UploadCloud },
  { id: 'engine', num: '4', label: 'Generate Videos', hint: 'Auto-create & download clips on Flow', icon: Film },
  { id: 'editor', num: '5', label: 'Edit & Export', hint: 'Subtitles, moving watermark & MP4', icon: Scissors },
  { id: 'hub', num: '6', label: 'Chrome Connect', hint: '1-minute Google Flow bridge setup', icon: Puzzle },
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
  const readyShots = project.shots.filter((s) => s.status === 'ready').length;

  const getTabMeta = (id: StudioTab): { complete: boolean; badge?: string } => {
    if (id === 'storyboard') {
      return {
        complete: project.characters.length > 0 && project.shots.length > 0,
        badge: project.shots.length > 0 ? `${project.shots.length}` : undefined,
      };
    }
    if (id === 'characters') {
      const done = project.characters.filter((c) => c.status === 'ready' || c.flowSynced || c.isNarrator).length;
      return {
        complete: project.characters.length > 0 && done === project.characters.length,
        badge: project.characters.length > 0 ? `${project.characters.length}` : undefined,
      };
    }
    if (id === 'engine') {
      return {
        complete: project.shots.length > 0 && readyShots === project.shots.length,
        badge: project.shots.length > 0 ? `${readyShots}/${project.shots.length}` : undefined,
      };
    }
    if (id === 'editor') {
      return { complete: Boolean(project.lastExportPath) };
    }
    if (id === 'hub') {
      return { complete: ready };
    }
    return { complete: false };
  };

  return (
    <header style={{ background: 'var(--bg-panel)', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0 }}>
      {/* Clean Top Studio Bar */}
      <div className="studio-topbar" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="brand-group" style={{ minWidth: 230 }}>
          <div className="brand-mark" aria-hidden="true">
            <Clapperboard size={18} strokeWidth={2.4} />
          </div>
          <div className="brand-meta">
            <span className="brand-title">Flow Video Studio</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Story → Google Flow Clips → Final MP4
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
          <span style={{ maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis' }}>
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
              borderColor: ready ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.4)',
              color: ready ? '#6ee7b7' : '#fcd34d',
            }}
            onClick={() => {
              onRefreshBridge();
              onSelectTab('hub');
            }}
            title={
              ready
                ? `Connected to ${bridgeStatus?.activeFlowTabUrl || 'Chrome'}`
                : 'Click to connect Chrome Extension in 1 minute'
            }
          >
            <span className={`status-dot ${ready ? 'ok' : 'warn'}`} />
            <span>{ready ? 'Chrome Connected' : 'Connect Chrome'}</span>
            <RefreshCw size={11} />
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onSelectTab('editor')}
          >
            <Scissors size={13} />
            <span>Export Studio</span>
          </button>
        </div>
      </div>

      {/* Friendly Guided 6-Step Strip */}
      <nav
        aria-label="Google Flow Studio workflow"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '7px 14px',
          overflowX: 'auto',
          background: '#0f1116',
        }}
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          const meta = getTabMeta(t.id);
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              className={`stage-tab ${active ? 'active' : ''} ${meta.complete ? 'complete' : ''}`}
              title={t.hint}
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
              <span className="stage-num">
                {meta.complete && !active ? <Check size={11} strokeWidth={3} /> : t.num}
              </span>
              <Icon size={13} />
              <span>{t.label}</span>
              {meta.badge && (
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    padding: '1px 5px',
                    borderRadius: 99,
                    background: active ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255, 255, 255, 0.07)',
                    color: active ? '#fcd34d' : 'var(--text-secondary)',
                  }}
                >
                  {meta.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
