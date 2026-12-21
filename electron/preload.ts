import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CharacterProfile,
  GenerateStoryRequest,
  RenderProgressEvent,
  SceneItem,
  StoryProject,
} from '../src/shared/types';

export interface SceneProgressEvent {
  projectId: string;
  sceneId: string;
  progress: number;
  statusText: string;
}

const api = {
  getHealth: () => ipcRenderer.invoke('studio:health'),
  getVoices: () => ipcRenderer.invoke('studio:getVoices'),
  getSettings: () => ipcRenderer.invoke('studio:getSettings'),
  saveSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('studio:saveSettings', partial),
  testGemini: (settings: AppSettings) => ipcRenderer.invoke('studio:testGemini', settings),
  testFal: (settings: AppSettings) => ipcRenderer.invoke('studio:testFal', settings),

  listProjects: () => ipcRenderer.invoke('studio:listProjects'),
  createProject: (name?: string) => ipcRenderer.invoke('studio:createProject', name),
  saveProject: (project: StoryProject) => ipcRenderer.invoke('studio:saveProject', project),
  deleteProject: (projectId: string) => ipcRenderer.invoke('studio:deleteProject', projectId),

  generateStory: (req: GenerateStoryRequest) => ipcRenderer.invoke('studio:generateStory', req),
  generateCharacterPortrait: (args: {
    projectId: string;
    character: CharacterProfile;
    style: StoryProject['style'];
    styleBible: string;
  }) => ipcRenderer.invoke('studio:generateCharacterPortrait', args),

  generateSceneClip: (args: { project: StoryProject; sceneId: string; demoMode?: boolean }) =>
    ipcRenderer.invoke('studio:generateSceneClip', args),

  generateVoiceover: (args: {
    projectId: string;
    scene: SceneItem;
    voiceId: string;
    rate: string;
    pitch: string;
  }) => ipcRenderer.invoke('studio:generateVoiceover', args),

  pickFile: (args: {
    kind: 'video' | 'image' | 'audio' | 'directory';
    copyToProject?: {
      projectId: string;
      subfolder: 'characters' | 'clips' | 'images' | 'audio';
      fileNamePrefix: string;
    };
  }) => ipcRenderer.invoke('studio:pickFile', args),

  exportVideo: (project: StoryProject) => ipcRenderer.invoke('studio:exportVideo', project),
  revealPath: (targetPath: string) => ipcRenderer.invoke('studio:revealPath', targetPath),

  onRenderProgress: (cb: (event: RenderProgressEvent) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, data: RenderProgressEvent) => cb(data);
    ipcRenderer.on('studio:renderProgress', listener);
    return () => ipcRenderer.removeListener('studio:renderProgress', listener);
  },

  onSceneProgress: (cb: (event: SceneProgressEvent) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, data: SceneProgressEvent) => cb(data);
    ipcRenderer.on('studio:sceneProgress', listener);
    return () => ipcRenderer.removeListener('studio:sceneProgress', listener);
  },
};

contextBridge.exposeInMainWorld('flowStudio', api);
