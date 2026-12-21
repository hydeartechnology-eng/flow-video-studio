import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, protocol, shell } from 'electron';
import type {
  AppSettings,
  CharacterProfile,
  GenerateStoryRequest,
  SceneItem,
  StoryProject,
  SystemHealth,
} from '../src/shared/types';
import {
  compileCharacterReferencePrompt,
  compileScenePrompt,
} from '../src/lib/promptCompiler';
import {
  createEmptyProject,
  deleteProject,
  getBaseDataDir,
  getProjectDir,
  listProjects,
  loadSettings,
  saveProject,
  saveSettings,
  toMediaUrl,
} from './services/storage';
import {
  generateImageWithGemini,
  generateImageWithPollinations,
  generateStoryWithGemini,
  generateVideoWithVeo,
  testGeminiConnection,
} from './services/geminiService';
import {
  generateImageWithFal,
  generateVideoWithFal,
  testFalConnection,
} from './services/falService';
import { CURATED_VOICES, synthesizeVoiceover } from './services/ttsService';
import {
  exportFinalProjectVideo,
  generateDemoMotionClip,
  probeDurationSec,
  renderImageToMotionClip,
  resolveFfmpegPath,
  resolveFfprobePath,
} from './services/ffmpegService';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#0c0d0f',
    title: 'Flow Video Studio',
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

function hydrateProjectMediaUrls(project: StoryProject): StoryProject {
  return {
    ...project,
    characters: project.characters.map((c) => ({
      ...c,
      referenceImageUrl: toMediaUrl(c.referenceImagePath, 'electron'),
    })),
    scenes: project.scenes.map((s) => ({
      ...s,
      videoUrl: toMediaUrl(s.videoPath, 'electron'),
      imageUrl: toMediaUrl(s.imagePath, 'electron'),
      audioUrl: toMediaUrl(s.audioPath, 'electron'),
    })),
  };
}

function registerIpcHandlers() {
  ipcMain.handle('studio:health', async (): Promise<SystemHealth> => {
    const ffmpegPath = resolveFfmpegPath();
    const ffprobePath = resolveFfprobePath();
    return {
      ffmpegAvailable: fs.existsSync(ffmpegPath) || ffmpegPath === 'ffmpeg' || ffmpegPath === 'ffmpeg.exe',
      ffmpegPath,
      ffprobeAvailable: fs.existsSync(ffprobePath) || ffprobePath === 'ffprobe' || ffprobePath === 'ffprobe.exe',
      edgeTtsAvailable: true,
      isElectron: true,
      platform: process.platform,
      projectsDir: getBaseDataDir(),
    };
  });

  ipcMain.handle('studio:getVoices', async () => CURATED_VOICES);

  ipcMain.handle('studio:getSettings', async () => loadSettings());
  ipcMain.handle('studio:saveSettings', async (_evt, partial: Partial<AppSettings>) =>
    saveSettings(partial)
  );
  ipcMain.handle('studio:testGemini', async (_evt, s: AppSettings) => testGeminiConnection(s));
  ipcMain.handle('studio:testFal', async (_evt, s: AppSettings) => testFalConnection(s));

  ipcMain.handle('studio:listProjects', async () =>
    listProjects().map(hydrateProjectMediaUrls)
  );
  ipcMain.handle('studio:createProject', async (_evt, name?: string) => {
    const created = saveProject(createEmptyProject(name));
    return hydrateProjectMediaUrls(created);
  });
  ipcMain.handle('studio:saveProject', async (_evt, project: StoryProject) => {
    const saved = saveProject(project);
    return hydrateProjectMediaUrls(saved);
  });
  ipcMain.handle('studio:deleteProject', async (_evt, projectId: string) =>
    deleteProject(projectId)
  );

  // Stage 1: AI Story & Character Bible Generation
  ipcMain.handle('studio:generateStory', async (_evt, req: GenerateStoryRequest) => {
    const settings = loadSettings();
    return generateStoryWithGemini(req, settings);
  });

  // Stage 2: Character Reference Portrait Generation (Consistency Vault)
  ipcMain.handle(
    'studio:generateCharacterPortrait',
    async (_evt, args: { projectId: string; character: CharacterProfile; style: StoryProject['style']; styleBible: string }) => {
      const settings = loadSettings();
      const projDir = getProjectDir(args.projectId);
      const outPath = path.join(projDir, 'characters', `${args.character.id}.png`);
      const prompt = compileCharacterReferencePrompt(args.character, args.style, args.styleBible);

      let generated = false;
      if (settings.geminiApiKey?.trim()) {
        try {
          await generateImageWithGemini(prompt, '1:1', outPath, settings);
          generated = true;
        } catch (err) {
          console.warn('[Portrait] Gemini image unavailable (likely Free Tier), falling back:', err);
        }
      }
      if (!generated && settings.falApiKey?.trim()) {
        try {
          await generateImageWithFal(prompt, '1:1', args.character.seed, outPath, settings);
          generated = true;
        } catch (err) {
          console.warn('[Portrait] Fal Flux unavailable, falling back to Free AI Image:', err);
        }
      }
      if (!generated) {
        await generateImageWithPollinations(prompt, '1:1', args.character.seed, outPath);
      }

      return {
        referenceImagePath: outPath,
        referenceImageUrl: toMediaUrl(outPath, 'electron'),
      };
    }
  );

  // Stage 3: Scene Video / Clip Generation & Auto-Download
  ipcMain.handle(
    'studio:generateSceneClip',
    async (
      _evt,
      args: {
        project: StoryProject;
        sceneId: string;
        demoMode?: boolean;
      }
    ) => {
      const settings = loadSettings();
      const scene = args.project.scenes.find((s) => s.id === args.sceneId);
      if (!scene) throw new Error('Scene not found.');

      const projDir = getProjectDir(args.project.id);
      const videoOut = path.join(projDir, 'clips', `${scene.id}.mp4`);
      const imageOut = path.join(projDir, 'images', `${scene.id}.png`);

      const { prompt, lockedCharacters } = compileScenePrompt(
        scene,
        args.project.characters,
        args.project.style,
        args.project.styleBible
      );

      // Pick primary locked character reference image (or existing scene keyframe) for visual continuity
      const refCharWithImage = lockedCharacters.find(
        (c) => c.referenceImagePath && fs.existsSync(c.referenceImagePath)
      );
      const refImagePath =
        scene.imagePath && fs.existsSync(scene.imagePath)
          ? scene.imagePath
          : refCharWithImage?.referenceImagePath;

      const sendSceneProgress = (progress: number, statusText: string) => {
        mainWindow?.webContents.send('studio:sceneProgress', {
          projectId: args.project.id,
          sceneId: scene.id,
          progress,
          statusText,
        });
      };

      if (args.demoMode) {
        sendSceneProgress(30, 'Synthesizing demo motion clip...');
        await generateDemoMotionClip(
          videoOut,
          scene.audioDurationSec || scene.durationSec || 5,
          args.project.aspectRatio,
          scene.index,
          args.project.exportConfig.fps
        );
        sendSceneProgress(100, 'Demo clip ready');
        return { videoPath: videoOut, videoUrl: toMediaUrl(videoOut, 'electron') };
      }

      if (scene.provider === 'free-ai-motion' || scene.provider === 'image-kenburns') {
        sendSceneProgress(20, 'Generating consistent AI scene visual...');
        let imgReady = false;
        if (scene.provider === 'image-kenburns' && settings.geminiApiKey?.trim()) {
          try {
            await generateImageWithGemini(prompt, args.project.aspectRatio, imageOut, settings);
            imgReady = true;
          } catch (err) {
            console.warn('[SceneImage] Gemini image unavailable, falling back:', err);
          }
        }
        if (!imgReady && scene.provider === 'image-kenburns' && settings.falApiKey?.trim()) {
          try {
            await generateImageWithFal(
              prompt,
              args.project.aspectRatio,
              lockedCharacters[0]?.seed,
              imageOut,
              settings
            );
            imgReady = true;
          } catch (err) {
            console.warn('[SceneImage] Fal image unavailable, falling back:', err);
          }
        }
        if (!imgReady) {
          await generateImageWithPollinations(
            prompt,
            args.project.aspectRatio,
            lockedCharacters[0]?.seed,
            imageOut,
            sendSceneProgress
          );
        }

        sendSceneProgress(70, 'Animating scene with Ken Burns cinema motion...');
        await renderImageToMotionClip(
          imageOut,
          videoOut,
          scene.audioDurationSec || scene.durationSec || 5,
          args.project.aspectRatio,
          args.project.exportConfig.fps,
          scene.index % 2 === 0 ? 'in' : 'out'
        );
        sendSceneProgress(100, 'Animated clip ready');
        return {
          imagePath: imageOut,
          imageUrl: toMediaUrl(imageOut, 'electron'),
          videoPath: videoOut,
          videoUrl: toMediaUrl(videoOut, 'electron'),
        };
      }

      if (scene.provider === 'fal-kling' || scene.provider === 'fal-wan') {
        await generateVideoWithFal(
          prompt,
          args.project.aspectRatio,
          scene.durationSec,
          scene.provider,
          videoOut,
          settings,
          refImagePath,
          sendSceneProgress
        );
        return { videoPath: videoOut, videoUrl: toMediaUrl(videoOut, 'electron') };
      }

      // Default: Google Veo
      await generateVideoWithVeo(
        prompt,
        args.project.aspectRatio,
        scene.durationSec,
        videoOut,
        settings,
        refImagePath,
        sendSceneProgress
      );
      return { videoPath: videoOut, videoUrl: toMediaUrl(videoOut, 'electron') };
    }
  );

  // Stage 4: Free Edge TTS Voiceover
  ipcMain.handle(
    'studio:generateVoiceover',
    async (
      _evt,
      args: { projectId: string; scene: SceneItem; voiceId: string; rate: string; pitch: string }
    ) => {
      const projDir = getProjectDir(args.projectId);
      const outPath = path.join(projDir, 'audio', `${args.scene.id}.mp3`);
      const res = await synthesizeVoiceover(
        args.scene.narration,
        args.voiceId,
        outPath,
        args.rate,
        args.pitch
      );
      return {
        audioPath: res.audioPath,
        audioUrl: toMediaUrl(res.audioPath, 'electron'),
        audioDurationSec: res.durationSec,
        usedFallback: res.usedFallback,
      };
    }
  );

  // File Pickers (Local Clip, Character Reference, BGM, Watermark PNG, Output Directory)
  ipcMain.handle(
    'studio:pickFile',
    async (
      _evt,
      args: {
        kind: 'video' | 'image' | 'audio' | 'directory';
        copyToProject?: { projectId: string; subfolder: 'characters' | 'clips' | 'images' | 'audio'; fileNamePrefix: string };
      }
    ) => {
      if (args.kind === 'directory') {
        const res = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
        if (res.canceled || !res.filePaths[0]) return null;
        return { filePath: res.filePaths[0], fileName: path.basename(res.filePaths[0]) };
      }

      const filtersMap = {
        video: [{ name: 'Video & Image Clips', extensions: ['mp4', 'mov', 'mkv', 'webm', 'png', 'jpg', 'jpeg', 'webp'] }],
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

  // Stage 5: Final FFmpeg Export
  ipcMain.handle('studio:exportVideo', async (_evt, project: StoryProject) => {
    const settings = loadSettings();
    const projDir = getProjectDir(project.id);
    const outDir = settings.defaultOutputDir || path.join(projDir, 'exports');

    const result = await exportFinalProjectVideo(project, projDir, outDir, (evt) => {
      mainWindow?.webContents.send('studio:renderProgress', evt);
    });

    const updated = saveProject({ ...project, lastExportPath: result.outputPath });
    return {
      ...result,
      project: hydrateProjectMediaUrls(updated),
      videoUrl: toMediaUrl(result.outputPath, 'electron'),
    };
  });

  ipcMain.handle('studio:revealPath', async (_evt, targetPath: string) => {
    if (targetPath && fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath);
      return true;
    }
    return false;
  });
}

app.whenReady().then(() => {
  // Register secure local media streaming protocol for <video>, <audio>, and <img> tags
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

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
