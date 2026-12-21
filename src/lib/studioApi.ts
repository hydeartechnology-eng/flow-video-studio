import type {
  AppSettings,
  BridgeStatus,
  EngineLogEntry,
  FlowCharacter,
  FlowProject,
  RenderProgressEvent,
  SystemHealth,
} from '../shared/types';

export interface StudioApiBridge {
  getHealth: () => Promise<SystemHealth>;
  getBridgeStatus: () => Promise<BridgeStatus | null>;
  pauseEngine: (paused: boolean) => Promise<{ paused: boolean }>;
  stopEngine: () => Promise<{ ok: boolean }>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;

  listProjects: () => Promise<FlowProject[]>;
  createProject: (name?: string) => Promise<FlowProject>;
  saveProject: (project: FlowProject) => Promise<FlowProject>;
  deleteProject: (projectId: string) => Promise<boolean>;

  listLibraryCharacters: () => Promise<FlowCharacter[]>;
  saveLibraryCharacter: (char: FlowCharacter) => Promise<FlowCharacter>;
  deleteLibraryCharacter: (idOrName: string) => Promise<boolean>;

  createCharacterOnFlow: (char: FlowCharacter) => Promise<FlowCharacter>;
  uploadCharacterToFlow: (char: FlowCharacter) => Promise<{ ok: boolean }>;

  generateShotOnFlow: (args: {
    project: FlowProject;
    shotId: string;
    demoMode?: boolean;
  }) => Promise<{
    videoPath: string;
    videoUrl?: string;
    actualDurationSec: number;
    fileSizeBytes: number;
  }>;

  scanFolderClips: (
    folderPath: string
  ) => Promise<
    Array<{ fileName: string; filePath: string; videoUrl?: string; durationSec: number; sizeBytes: number }>
  >;

  exportVideo: (project: FlowProject) => Promise<{
    outputPath: string;
    srtPath?: string;
    project: FlowProject;
    videoUrl?: string;
  }>;

  pickFile: (args: {
    kind: 'video' | 'image' | 'audio' | 'directory';
    copyToProject?: { projectId: string; subfolder: 'clips' | 'images' | 'audio'; fileNamePrefix: string };
  }) => Promise<{
    filePath: string;
    fileUrl?: string;
    fileName: string;
    durationSec?: number;
  } | null>;

  openPath: (targetPath: string) => Promise<boolean>;
  openExtensionFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<boolean>;

  onRenderProgress: (cb: (event: RenderProgressEvent) => void) => () => void;
  onEngineLog: (cb: (entry: EngineLogEntry) => void) => () => void;
  onBridgeStatus: (cb: (status: BridgeStatus) => void) => () => void;
}

declare global {
  interface Window {
    flowStudio?: StudioApiBridge;
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

function createHttpBridge(): StudioApiBridge {
  const renderListeners = new Set<(e: RenderProgressEvent) => void>();
  const logListeners = new Set<(e: EngineLogEntry) => void>();
  const statusListeners = new Set<(s: BridgeStatus) => void>();

  return {
    getHealth: () => apiFetch<SystemHealth>('/api/health'),
    getBridgeStatus: () => apiFetch<BridgeStatus>('/api/bridge-status'),
    pauseEngine: async (paused) => ({ paused }),
    stopEngine: async () => ({ ok: true }),
    getSettings: () => apiFetch<AppSettings>('/api/settings'),
    saveSettings: (partial) =>
      apiFetch<AppSettings>('/api/settings', { method: 'POST', body: JSON.stringify(partial) }),

    listProjects: () => apiFetch<FlowProject[]>('/api/projects'),
    createProject: (name) =>
      apiFetch<FlowProject>('/api/projects/create', { method: 'POST', body: JSON.stringify({ name }) }),
    saveProject: (project) =>
      apiFetch<FlowProject>('/api/projects/save', { method: 'POST', body: JSON.stringify(project) }),
    async deleteProject(projectId) {
      const r = await apiFetch<{ ok: boolean }>('/api/projects/delete', {
        method: 'POST',
        body: JSON.stringify({ projectId }),
      });
      return r.ok;
    },

    listLibraryCharacters: () => apiFetch<FlowCharacter[]>('/api/library'),
    saveLibraryCharacter: (char) =>
      apiFetch<FlowCharacter>('/api/library/save', { method: 'POST', body: JSON.stringify(char) }),
    async deleteLibraryCharacter(idOrName) {
      const r = await apiFetch<{ ok: boolean }>('/api/library/delete', {
        method: 'POST',
        body: JSON.stringify({ idOrName }),
      });
      return r.ok;
    },

    async createCharacterOnFlow() {
      throw new Error('Google Flow Character Automation runs inside the Windows Desktop App (.exe) with the Chrome Extension connected.');
    },
    async uploadCharacterToFlow() {
      throw new Error('Google Flow Uploader runs inside the Windows Desktop App (.exe) with the Chrome Extension connected.');
    },

    generateShotOnFlow: (args) =>
      apiFetch('/api/generate-shot', { method: 'POST', body: JSON.stringify(args) }),

    scanFolderClips: async () => [],

    async exportVideo(project) {
      const pollId = window.setInterval(async () => {
        try {
          const st = await apiFetch<RenderProgressEvent | null>(
            `/api/render-status?projectId=${encodeURIComponent(project.id)}`
          );
          if (st) renderListeners.forEach((cb) => cb(st));
        } catch {
          // ignore
        }
      }, 650);
      try {
        const res = await apiFetch<{
          outputPath: string;
          srtPath?: string;
          project: FlowProject;
          videoUrl?: string;
        }>('/api/export-video', { method: 'POST', body: JSON.stringify(project) });
        return res;
      } finally {
        window.clearInterval(pollId);
      }
    },

    async pickFile({ kind }) {
      if (kind === 'directory') {
        return { filePath: '~/FlowVideoStudio/downloads/new_story', fileName: 'new_story' };
      }
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = kind === 'video' ? 'video/*' : kind === 'image' ? 'image/*' : 'audio/*';
        input.onchange = () => {
          const f = input.files?.[0];
          if (!f) return resolve(null);
          resolve({ filePath: f.name, fileUrl: URL.createObjectURL(f), fileName: f.name });
        };
        input.click();
      });
    },

    async openPath(targetPath) {
      if (!targetPath) return false;
      const a = document.createElement('a');
      a.href = `/api/media?path=${encodeURIComponent(targetPath)}&download=1`;
      a.download = targetPath.split(/[\\/]/).pop() || 'export.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    },
    async openExtensionFolder() {
      return 'chrome-extension/';
    },
    async openExternal(url) {
      window.open(url, '_blank');
      return true;
    },

    onRenderProgress(cb) {
      renderListeners.add(cb);
      return () => renderListeners.delete(cb);
    },
    onEngineLog(cb) {
      logListeners.add(cb);
      return () => logListeners.delete(cb);
    },
    onBridgeStatus(cb) {
      statusListeners.add(cb);
      return () => statusListeners.delete(cb);
    },
  };
}

let cached: StudioApiBridge | null = null;
export function getStudioApi(): StudioApiBridge {
  if (window.flowStudio) return window.flowStudio;
  if (!cached) cached = createHttpBridge();
  return cached;
}
