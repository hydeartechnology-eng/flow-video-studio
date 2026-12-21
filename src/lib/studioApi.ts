import type {
  AppSettings,
  CharacterProfile,
  GenerateStoryRequest,
  GenerateStoryResult,
  RenderProgressEvent,
  SceneItem,
  StoryProject,
  SystemHealth,
  TtsVoiceOption,
} from '../shared/types';

export interface SceneProgressEvent {
  projectId: string;
  sceneId: string;
  progress: number;
  statusText: string;
}

export interface StudioApiBridge {
  getHealth: () => Promise<SystemHealth>;
  getVoices: () => Promise<TtsVoiceOption[]>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  testGemini: (settings: AppSettings) => Promise<{ ok: boolean; message: string }>;
  testFal: (settings: AppSettings) => Promise<{ ok: boolean; message: string }>;
  listProjects: () => Promise<StoryProject[]>;
  createProject: (name?: string) => Promise<StoryProject>;
  saveProject: (project: StoryProject) => Promise<StoryProject>;
  deleteProject: (projectId: string) => Promise<boolean>;
  generateStory: (req: GenerateStoryRequest) => Promise<GenerateStoryResult>;
  generateCharacterPortrait: (args: {
    projectId: string;
    character: CharacterProfile;
    style: StoryProject['style'];
    styleBible: string;
  }) => Promise<{ referenceImagePath: string; referenceImageUrl?: string }>;
  generateSceneClip: (args: {
    project: StoryProject;
    sceneId: string;
    demoMode?: boolean;
  }) => Promise<{
    videoPath?: string;
    videoUrl?: string;
    imagePath?: string;
    imageUrl?: string;
  }>;
  generateVoiceover: (args: {
    projectId: string;
    scene: SceneItem;
    voiceId: string;
    rate: string;
    pitch: string;
  }) => Promise<{
    audioPath: string;
    audioUrl?: string;
    audioDurationSec: number;
    usedFallback: boolean;
  }>;
  pickFile: (args: {
    kind: 'video' | 'image' | 'audio' | 'directory';
    copyToProject?: {
      projectId: string;
      subfolder: 'characters' | 'clips' | 'images' | 'audio';
      fileNamePrefix: string;
    };
  }) => Promise<{
    filePath: string;
    fileUrl?: string;
    fileName: string;
    durationSec?: number;
  } | null>;
  exportVideo: (project: StoryProject) => Promise<{
    outputPath: string;
    srtPath?: string;
    project: StoryProject;
    videoUrl?: string;
    downloadUrl?: string;
  }>;
  revealPath: (targetPath: string) => Promise<boolean>;
  onRenderProgress: (cb: (event: RenderProgressEvent) => void) => () => void;
  onSceneProgress: (cb: (event: SceneProgressEvent) => void) => () => void;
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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Live HTTP Studio Backend Bridge (used when running in browser preview / Vite server).
 * Calls the exact same real Gemini, Fal.ai, Free Edge TTS, and FFmpeg MP4 export engine!
 */
function createHttpBackendBridge(): StudioApiBridge {
  const renderListeners = new Set<(e: RenderProgressEvent) => void>();
  const sceneListeners = new Set<(e: SceneProgressEvent) => void>();

  return {
    getHealth: () => apiFetch<SystemHealth>('/api/health'),
    getVoices: () => apiFetch<TtsVoiceOption[]>('/api/voices'),
    getSettings: () => apiFetch<AppSettings>('/api/settings'),
    saveSettings: (partial) =>
      apiFetch<AppSettings>('/api/settings', { method: 'POST', body: JSON.stringify(partial) }),
    testGemini: (settings) =>
      apiFetch<{ ok: boolean; message: string }>('/api/test-gemini', {
        method: 'POST',
        body: JSON.stringify(settings),
      }),
    testFal: (settings) =>
      apiFetch<{ ok: boolean; message: string }>('/api/test-fal', {
        method: 'POST',
        body: JSON.stringify(settings),
      }),
    listProjects: () => apiFetch<StoryProject[]>('/api/projects'),
    createProject: (name) =>
      apiFetch<StoryProject>('/api/projects/create', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    saveProject: (project) =>
      apiFetch<StoryProject>('/api/projects/save', {
        method: 'POST',
        body: JSON.stringify(project),
      }),
    async deleteProject(projectId) {
      const r = await apiFetch<{ ok: boolean }>('/api/projects/delete', {
        method: 'POST',
        body: JSON.stringify({ projectId }),
      });
      return r.ok;
    },
    generateStory: (req) =>
      apiFetch<GenerateStoryResult>('/api/generate-story', {
        method: 'POST',
        body: JSON.stringify(req),
      }),
    generateCharacterPortrait: (args) =>
      apiFetch<{ referenceImagePath: string; referenceImageUrl?: string }>(
        '/api/generate-portrait',
        { method: 'POST', body: JSON.stringify(args) }
      ),
    async generateSceneClip(args) {
      sceneListeners.forEach((cb) =>
        cb({
          projectId: args.project.id,
          sceneId: args.sceneId,
          progress: 25,
          statusText: args.demoMode ? 'Rendering demo clip via FFmpeg...' : 'Generating clip...',
        })
      );
      const res = await apiFetch<{
        videoPath?: string;
        videoUrl?: string;
        imagePath?: string;
        imageUrl?: string;
      }>('/api/generate-clip', { method: 'POST', body: JSON.stringify(args) });
      sceneListeners.forEach((cb) =>
        cb({
          projectId: args.project.id,
          sceneId: args.sceneId,
          progress: 100,
          statusText: 'Clip ready',
        })
      );
      return res;
    },
    generateVoiceover: (args) =>
      apiFetch<{
        audioPath: string;
        audioUrl?: string;
        audioDurationSec: number;
        usedFallback: boolean;
      }>('/api/generate-voiceover', { method: 'POST', body: JSON.stringify(args) }),

    async pickFile({ kind, copyToProject }) {
      if (kind === 'directory') {
        return { filePath: '~/FlowVideoStudio/exports', fileName: 'exports' };
      }
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept =
          kind === 'video' ? 'video/*,image/*' : kind === 'image' ? 'image/*' : 'audio/*';
        input.onchange = async () => {
          const f = input.files?.[0];
          if (!f) {
            resolve(null);
            return;
          }
          try {
            if (copyToProject) {
              const dataBase64 = await fileToBase64(f);
              const uploaded = await apiFetch<{
                filePath: string;
                fileUrl: string;
                fileName: string;
              }>('/api/upload-file', {
                method: 'POST',
                body: JSON.stringify({
                  projectId: copyToProject.projectId,
                  subfolder: copyToProject.subfolder,
                  fileName: f.name,
                  dataBase64,
                }),
              });
              resolve(uploaded);
            } else {
              resolve({ filePath: f.name, fileUrl: URL.createObjectURL(f), fileName: f.name });
            }
          } catch {
            resolve(null);
          }
        };
        input.click();
      });
    },

    async exportVideo(project) {
      // Poll server render progress while FFmpeg runs
      const pollId = window.setInterval(async () => {
        try {
          const st = await apiFetch<RenderProgressEvent | null>(
            `/api/render-status?projectId=${encodeURIComponent(project.id)}`
          );
          if (st) renderListeners.forEach((cb) => cb(st));
        } catch {
          // ignore transient poll error
        }
      }, 650);

      try {
        const res = await apiFetch<{
          outputPath: string;
          srtPath?: string;
          project: StoryProject;
          videoUrl?: string;
          downloadUrl?: string;
        }>('/api/export-video', { method: 'POST', body: JSON.stringify(project) });

        renderListeners.forEach((cb) =>
          cb({
            projectId: project.id,
            stage: 'done',
            percent: 100,
            message: `Exported successfully: ${project.exportConfig.outputFileName}`,
            outputPath: res.outputPath,
          })
        );
        return res;
      } finally {
        window.clearInterval(pollId);
      }
    },

    async revealPath(targetPath) {
      if (!targetPath) return false;
      const a = document.createElement('a');
      a.href = `/api/media?path=${encodeURIComponent(targetPath)}&download=1`;
      a.download = targetPath.split(/[\\/]/).pop() || 'flow_video_export.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    },

    onRenderProgress(cb) {
      renderListeners.add(cb);
      return () => renderListeners.delete(cb);
    },
    onSceneProgress(cb) {
      sceneListeners.add(cb);
      return () => sceneListeners.delete(cb);
    },
  };
}

let cachedBridge: StudioApiBridge | null = null;

export function getStudioApi(): StudioApiBridge {
  if (window.flowStudio) return window.flowStudio;
  if (!cachedBridge) cachedBridge = createHttpBackendBridge();
  return cachedBridge;
}
