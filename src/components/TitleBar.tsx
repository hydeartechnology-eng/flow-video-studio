import {
  Clapperboard,
  FolderOpen,
  Settings,
  Sparkles,
  Users,
  Film,
  Mic,
  Download,
  ChevronDown,
  Check,
} from 'lucide-react';
import type { StoryProject, StudioStage, SystemHealth } from '../shared/types';

interface TitleBarProps {
  project: StoryProject;
  activeStage: StudioStage;
  onSelectStage: (stage: StudioStage) => void;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
  hasApiKey: boolean;
  health: SystemHealth | null;
}

const STAGES: Array<{ id: StudioStage; num: string; label: string; icon: typeof Sparkles }> = [
  { id: 'story', num: '1', label: 'Story & Script', icon: Sparkles },
  { id: 'characters', num: '2', label: 'Characters', icon: Users },
  { id: 'scenes', num: '3', label: 'Scenes & Clips', icon: Film },
  { id: 'audio', num: '4', label: 'Voice & Subs', icon: Mic },
  { id: 'export', num: '5', label: 'Timeline & Export', icon: Download },
];

export function TitleBar({
  project,
  activeStage,
  onSelectStage,
  onOpenProjects,
  onOpenSettings,
  hasApiKey,
  health,
}: TitleBarProps) {
  const isStageComplete = (id: StudioStage): boolean => {
    if (id === 'story') return project.scenes.length > 0;
    if (id === 'characters')
      return project.characters.length > 0 && project.characters.some((c) => c.consistencyLocked);
    if (id === 'scenes')
      return project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.videoPath || s.imagePath));
    if (id === 'audio')
      return project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.audioPath));
    if (id === 'export') return Boolean(project.lastExportPath);
    return false;
  };

  return (
    <header className="studio-topbar">
      <div className="brand-group">
        <div className="brand-mark" aria-hidden="true">
          <Clapperboard size={18} strokeWidth={2.4} />
        </div>
        <div className="brand-meta">
          <span className="brand-title">Flow Video Studio</span>
          <button
            id="btn-open-projects"
            type="button"
            className="project-selector-btn"
            onClick={onOpenProjects}
            title="Switch or manage projects"
          >
            <FolderOpen size={12} />
            <span className="project-selector-name">{project.name}</span>
            <ChevronDown size={12} />
          </button>
        </div>
      </div>

      <nav className="pipeline-stepper" aria-label="Video production pipeline">
        {STAGES.map((stage) => {
          const Icon = stage.icon;
          const active = activeStage === stage.id;
          const done = !active && isStageComplete(stage.id);
          return (
            <button
              key={stage.id}
              id={`stage-tab-${stage.id}`}
              type="button"
              className={`stage-tab ${active ? 'active' : ''} ${done ? 'complete' : ''}`}
              onClick={() => onSelectStage(stage.id)}
            >
              <span className="stage-num">{done ? <Check size={12} strokeWidth={2.8} /> : stage.num}</span>
              <Icon size={14} />
              <span>{stage.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="topbar-actions">
        <div
          className="status-chip"
          title={health?.ffmpegPath || 'FFmpeg engine status'}
        >
          <span className={`status-dot ${hasApiKey ? 'ok' : 'warn'}`} />
          <span>{hasApiKey ? 'API Ready' : 'Demo Mode'}</span>
        </div>
        <button
          id="btn-open-settings"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onOpenSettings}
        >
          <Settings size={14} />
          <span>API Keys</span>
        </button>
      </div>
    </header>
  );
}
