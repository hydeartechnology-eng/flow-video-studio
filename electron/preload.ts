import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BridgeStatus,
  EngineLogEntry,
  FlowCharacter,
  FlowProject,
  RenderProgressEvent,
} from '../src/shared/types';

const api = {
  getHealth: () => ipcRenderer.invoke('studio:health'),
  getBridgeStatus: () => ipcRenderer.invoke('studio:getBridgeStatus'),
  pauseEngine: (paused: boolean) => ipcRenderer.invoke('studio:pauseEngine', paused),
  stopEngine: () => ipcRenderer.invoke('studio:stopEngine'),

  getSettings: () => ipcRenderer.invoke('studio:getSettings'),
  saveSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('studio:saveSettings', partial),

  listProjects: () => ipcRenderer.invoke('studio:listProjects'),
  createProject: (name?: string) => ipcRenderer.invoke('studio:createProject', name),
  saveProject: (project: FlowProject) => ipcRenderer.invoke('studio:saveProject', project),
  deleteProject: (projectId: string) => ipcRenderer.invoke('studio:deleteProject', projectId),

  listLibraryCharacters: () => ipcRenderer.invoke('studio:listLibraryCharacters'),
  saveLibraryCharacter: (char: FlowCharacter) => ipcRenderer.invoke('studio:saveLibraryCharacter', char),
  deleteLibraryCharacter: (idOrName: string) => ipcRenderer.invoke('studio:deleteLibraryCharacter', idOrName),

  createCharacterOnFlow: (char: FlowCharacter) => ipcRenderer.invoke('studio:createCharacterOnFlow', char),
  uploadCharacterToFlow: (char: FlowCharacter) => ipcRenderer.invoke('studio:uploadCharacterToFlow', char),

  generateShotOnFlow: (args: { project: FlowProject; shotId: string; demoMode?: boolean }) =>
    ipcRenderer.invoke('studio:generateShotOnFlow', args),

  scanFolderClips: (folderPath: string) => ipcRenderer.invoke('studio:scanFolderClips', folderPath),
  exportVideo: (project: FlowProject) => ipcRenderer.invoke('studio:exportVideo', project),

  pickFile: (args: {
    kind: 'video' | 'image' | 'audio' | 'directory';
    copyToProject?: { projectId: string; subfolder: 'clips' | 'images' | 'audio'; fileNamePrefix: string };
  }) => ipcRenderer.invoke('studio:pickFile', args),

  openPath: (targetPath: string) => ipcRenderer.invoke('studio:openPath', targetPath),
  openExtensionFolder: () => ipcRenderer.invoke('studio:openExtensionFolder'),
  openExternal: (url: string) => ipcRenderer.invoke('studio:openExternal', url),

  onRenderProgress: (cb: (event: RenderProgressEvent) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, data: RenderProgressEvent) => cb(data);
    ipcRenderer.on('studio:renderProgress', listener);
    return () => ipcRenderer.removeListener('studio:renderProgress', listener);
  },

  onEngineLog: (cb: (entry: EngineLogEntry) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, data: EngineLogEntry) => cb(data);
    ipcRenderer.on('studio:engineLog', listener);
    return () => ipcRenderer.removeListener('studio:engineLog', listener);
  },

  onBridgeStatus: (cb: (status: BridgeStatus) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, data: BridgeStatus) => cb(data);
    ipcRenderer.on('studio:bridgeStatus', listener);
    return () => ipcRenderer.removeListener('studio:bridgeStatus', listener);
  },
};

contextBridge.exposeInMainWorld('flowStudio', api);
