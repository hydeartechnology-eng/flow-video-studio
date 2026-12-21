import { useState } from 'react';
import { FolderPlus, Trash2, X, Film } from 'lucide-react';
import type { StoryProject } from '../shared/types';

interface ProjectDrawerProps {
  projects: StoryProject[];
  activeProjectId: string;
  onSelect: (project: StoryProject) => void;
  onCreate: (name: string) => void;
  onDelete: (projectId: string) => void;
  onClose: () => void;
}

export function ProjectDrawer({
  projects,
  activeProjectId,
  onSelect,
  onCreate,
  onDelete,
  onClose,
}: ProjectDrawerProps) {
  const [newName, setNewName] = useState('');

  const handleCreate = () => {
    const trimmed = newName.trim() || `Story Project ${projects.length + 1}`;
    onCreate(trimmed);
    setNewName('');
    onClose();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>
            Studio Projects
          </strong>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 14, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="input-new-project-name"
              className="input"
              placeholder="New story project title..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
            <button id="btn-create-project" type="button" className="btn btn-primary btn-sm" onClick={handleCreate}>
              <FolderPlus size={15} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
          {projects.map((p) => {
            const active = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className={`project-list-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onSelect(p);
                  onClose();
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 13.5,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.name}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginTop: 4,
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    <span>
                      <Film size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                      {p.scenes.length} scenes
                    </span>
                    <span>{p.aspectRatio}</span>
                    <span>{p.characters.length} chars</span>
                  </div>
                </div>
                {projects.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    title="Delete project"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(p.id);
                    }}
                  >
                    <Trash2 size={14} color="#ef4444" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
