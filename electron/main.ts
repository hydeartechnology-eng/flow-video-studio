import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, protocol, shell } from 'electron';
import type {
  AppSettings,
  FlowCharacter,
  FlowProject,
  SystemHealth,
} from '../src/shared/types';
import {
  createEmptyProject,
  deleteLibraryCharacter,
  deleteProject,
  getBaseDataDir,
  getProjectDir,
  listLibraryCharacters,
  listProjects,
  loadSettings,
  saveLibraryCharacter,
  saveProject,
  saveSettings,
  toMediaUrl,
} from './services/storage';
import { FlowBridgeServer } from './services/flowBridge';
import {
  exportFlowProjectVideo,
  generateDemoMotionClip,
  probeDurationSec,
  resolveFfmpegPath,
  resolveFfprobePath,
} from './services/ffmpegService';

let mainWindow: BrowserWindow | null = null;
let bridge: FlowBridgeServer | null = null;

function resolveExtensionDir(): string {
  const packaged = path.join(process.resourcesPath || '', 'chrome-extension');
  if (fs.existsSync(packaged)) return packaged;
  const localDev = path.resolve(__dirname, '../chrome-extension');
  if (fs.existsSync(localDev)) return localDev;
  return path.resolve(process.cwd(), 'chrome-extension');
}

function hydrateProject(project: FlowProject): FlowProject {
  return {
    ...project,
    characters: project.characters.map((c) => ({
      ...c,
      portraitUrl: toMediaUrl(c.portraitPath, 'electron'),
      bodySheetUrl: toMediaUrl(c.bodySheetPath, 'electron'),
    })),
    shots: project.shots.map((s) => ({
      ...s,
      videoUrl: toMediaUrl(s.videoPath, 'electron'),
    })),
  };
}

function hydrateLibraryChar(c: FlowCharacter): FlowCharacter {
  return {
    ...c,
    portraitUrl: toMediaUrl(c.portraitPath, 'electron'),
    bodySheetUrl: toMediaUrl(c.bodySheetPath, 'electron'),
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#0b0c0e',
    title: 'Flow Video Studio — Google Flow Automation & Clip Merger',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('studio:health', async (): Promise<SystemHealth> => {
    const ffmpegPath = resolveFfmpegPath();
    const ffprobePath = resolveFfprobePath();
    return {
      ffmpegAvailable: fs.existsSync(ffmpegPath) || ffmpegPath === 'ffmpeg' || ffmpegPath === 'ffmpeg.exe',
      ffmpegPath,
      ffprobeAvailable: fs.existsSync(ffprobePath) || ffprobePath === 'ffprobe' || ffprobePath === 'ffprobe.exe',
      isElectron: true,
      platform: process.platform,
      projectsDir: getBaseDataDir(),
      extensionDir: resolveExtensionDir(),
    };
  });

  ipcMain.handle('studio:getBridgeStatus', async () => bridge?.getStatus() || null);
  ipcMain.handle('studio:pauseEngine', async (_evt, paused: boolean) => {
    bridge?.setPaused(paused);
    return { paused: bridge?.isPaused() ?? false };
  });
  ipcMain.handle('studio:stopEngine', async () => {
    bridge?.requestStop();
    return { ok: true };
  });

  ipcMain.handle('studio:getSettings', async () => loadSettings());
  ipcMain.handle('studio:saveSettings', async (_evt, partial: Partial<AppSettings>) => saveSettings(partial));

  ipcMain.handle('studio:listProjects', async () => listProjects().map(hydrateProject));
  ipcMain.handle('studio:createProject', async (_evt, name?: string) =>
    hydrateProject(saveProject(createEmptyProject(name)))
  );
  ipcMain.handle('studio:saveProject', async (_evt, project: FlowProject) =>
    hydrateProject(saveProject(project))
  );
  ipcMain.handle('studio:deleteProject', async (_evt, projectId: string) => deleteProject(projectId));

  // Global Character Library
  ipcMain.handle('studio:listLibraryCharacters', async () =>
    listLibraryCharacters().map(hydrateLibraryChar)
  );
  ipcMain.handle('studio:saveLibraryCharacter', async (_evt, char: FlowCharacter) =>
    hydrateLibraryChar(saveLibraryCharacter(char))
  );
  ipcMain.handle('studio:deleteLibraryCharacter', async (_evt, idOrName: string) =>
    deleteLibraryCharacter(idOrName)
  );

  // Tab 2: Run Character Studio Automation on Google Flow
  ipcMain.handle('studio:createCharacterOnFlow', async (_evt, char: FlowCharacter) => {
    if (!bridge) throw new Error('Flow Bridge is not running.');
    bridge.resetStopFlag();
    const settings = loadSettings();
    const updated = await bridge.createCharacterOnFlow(char, settings.characterTimeoutSec);
    return hydrateLibraryChar(updated);
  });

  // Tab 3: Upload Cached Character back into Google Flow
  ipcMain.handle('studio:uploadCharacterToFlow', async (_evt, char: FlowCharacter) => {
    if (!bridge) throw new Error('Flow Bridge is not running.');
    bridge.resetStopFlag();
    const settings = loadSettings();
    await bridge.uploadCharacterToFlow(char, settings.characterTimeoutSec);
    return { ok: true };
  });

  // Tab 4: Run Video Shot Generation on Google Flow (or Free Demo Clip synthesis)
  ipcMain.handle(
    'studio:generateShotOnFlow',
    async (_evt, args: { project: FlowProject; shotId: string; demoMode?: boolean }) => {
      const shot = args.project.shots.find((s) => s.id === args.shotId);
      if (!shot) throw new Error('Shot not found.');

      const downloadFolder =
        args.project.downloadFolder || path.join(getProjectDir(args.project.id), 'clips');
      fs.mkdirSync(downloadFolder, { recursive: true });

      if (args.demoMode) {
        const outPath = path.join(downloadFolder, `${shot.id}.mp4`);
        bridge?.emitLog('video', 'info', `Synthesizing local demo clip for ${shot.id}...`);
        await generateDemoMotionClip(
          outPath,
          shot.durationSec || 5,
          args.project.aspectRatio,
          shot.index,
          args.project.exportConfig.fps
        );
        const stat = fs.statSync(outPath);
        const dur = await probeDurationSec(outPath);
        bridge?.emitLog('video', 'ok', `Demo clip '${shot.id}' ready (${dur.toFixed(1)}s).`);
        return {
          videoPath: outPath,
          videoUrl: toMediaUrl(outPath, 'electron'),
          actualDurationSec: Number(dur.toFixed(2)),
          fileSizeBytes: stat.size,
        };
      }

      if (!bridge) throw new Error('Flow Bridge is not running.');
      bridge.resetStopFlag();
      const settings = loadSettings();
      const res = await bridge.generateShotOnFlow(
        shot,
        downloadFolder,
        args.project.exportConfig.downloadQuality || settings.downloadQuality,
        settings.shotTimeoutSec
      );
      return {
        ...res,
        videoUrl: toMediaUrl(res.videoPath, 'electron'),
      };
    }
  );

  // Scan existing downloaded MP4s inside a story folder
  ipcMain.handle('studio:scanFolderClips', async (_evt, folderPath: string) => {
    if (!folderPath || !fs.existsSync(folderPath)) return [];
    const files = fs
      .readdirSync(folderPath)
      .filter((f) => /\.(mp4|mov|webm|mkv)$/i.test(f))
      .sort();
    const results: Array<{ fileName: string; filePath: string; videoUrl?: string; durationSec: number; sizeBytes: number }> = [];
    for (const f of files) {
      const full = path.join(folderPath, f);
      const stat = fs.statSync(full);
      const dur = await probeDurationSec(full);
      results.push({
        fileName: f,
        filePath: full,
        videoUrl: toMediaUrl(full, 'electron'),
        durationSec: Number(dur.toFixed(2)),
        sizeBytes: stat.size,
      });
    }
    return results;
  });

  // Tab 5: Final FFmpeg Merge & Moving Watermark Export
  ipcMain.handle('studio:exportVideo', async (_evt, project: FlowProject) => {
    const settings = loadSettings();
    const projDir = getProjectDir(project.id);
    const outDir = settings.defaultOutputDir || path.join(projDir, 'exports');

    const result = await exportFlowProjectVideo(project, projDir, outDir, (evt) => {
      mainWindow?.webContents.send('studio:renderProgress', evt);
    });

    const saved = saveProject({ ...project, lastExportPath: result.outputPath });
    return {
      ...result,
      project: hydrateProject(saved),
      videoUrl: toMediaUrl(result.outputPath, 'electron'),
    };
  });

  // Native File & Directory Pickers
  ipcMain.handle(
    'studio:pickFile',
    async (
      _evt,
      args: {
        kind: 'video' | 'image' | 'audio' | 'directory';
        copyToProject?: { projectId: string; subfolder: 'clips' | 'images' | 'audio'; fileNamePrefix: string };
      }
    ) => {
      if (args.kind === 'directory') {
        const res = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
        if (res.canceled || !res.filePaths[0]) return null;
        return { filePath: res.filePaths[0], fileName: path.basename(res.filePaths[0]) };
      }

      const filtersMap = {
        video: [{ name: 'Video Clips', extensions: ['mp4', 'mov', 'mkv', 'webm'] }],
        image: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
        audio: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] }],
      };

      const res = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: filtersMap[args.kind],
      });
      if (res.canceled || !res.filePaths[0]) return null;

      let finalPath = res.filePaths[0];
      if (args.copyToProject) {
        const projDir = getProjectDir(args.copyToProject.projectId);
        const ext = path.extname(finalPath) || '.bin';
        const dest = path.join(
          projDir,
          args.copyToProject.subfolder,
          `${args.copyToProject.fileNamePrefix}_${Date.now()}${ext}`
        );
        fs.copyFileSync(finalPath, dest);
        finalPath = dest;
      }

      const durationSec = args.kind === 'video' || args.kind === 'audio' ? await probeDurationSec(finalPath) : undefined;
      return {
        filePath: finalPath,
        fileUrl: toMediaUrl(finalPath, 'electron'),
        fileName: path.basename(finalPath),
        durationSec,
      };
    }
  );

  ipcMain.handle('studio:openPath', async (_evt, targetPath: string) => {
    if (!targetPath) return false;
    if (!fs.existsSync(targetPath)) {
      fs.mkdirSync(targetPath, { recursive: true });
    }
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      await shell.openPath(targetPath);
    } else {
      shell.showItemInFolder(targetPath);
    }
    return true;
  });

  ipcMain.handle('studio:openExtensionFolder', async () => {
    const extDir = resolveExtensionDir();
    if (fs.existsSync(extDir)) {
      await shell.openPath(extDir);
      return extDir;
    }
    return null;
  });

  ipcMain.handle('studio:openExternal', async (_evt, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });
}

app.whenReady().then(async () => {
  protocol.registerFileProtocol('flow-media', (request, callback) => {
    try {
      const urlObj = new URL(request.url);
      const filePath = urlObj.searchParams.get('path');
      if (filePath && fs.existsSync(filePath)) {
        callback({ path: filePath });
      } else {
        callback({ error: -6 });
      }
    } catch {
      callback({ error: -2 });
    }
  });

  const settings = loadSettings();
  bridge = new FlowBridgeServer(settings.bridgePort || 4789);
  bridge.onLog((entry) => {
    mainWindow?.webContents.send('studio:engineLog', entry);
  });
  bridge.onStatus((status) => {
    mainWindow?.webContents.send('studio:bridgeStatus', status);
  });

  try {
    await bridge.start();
  } catch (err) {
    console.error('[Main] Failed to start FlowBridgeServer:', err);
  }

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  bridge?.stop();
  if (process.platform !== 'darwin') app.quit();
});
