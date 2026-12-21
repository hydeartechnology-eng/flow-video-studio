import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type {
  AppSettings,
  CharacterProfile,
  GenerateStoryRequest,
  RenderProgressEvent,
  SceneItem,
  StoryProject,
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
} from '../electron/services/storage';
import {
  generateImageWithGemini,
  generateImageWithPollinations,
  generateStoryWithGemini,
  generateVideoWithVeo,
  testGeminiConnection,
} from '../electron/services/geminiService';
import {
  generateImageWithFal,
  generateVideoWithFal,
  testFalConnection,
} from '../electron/services/falService';
import { CURATED_VOICES, synthesizeVoiceover } from '../electron/services/ttsService';
import {
  exportFinalProjectVideo,
  generateDemoMotionClip,
  renderImageToMotionClip,
  resolveFfmpegPath,
  resolveFfprobePath,
} from '../electron/services/ffmpegService';

function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve((text ? JSON.parse(text) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function hydrateHttpMediaUrls(project: StoryProject): StoryProject {
  return {
    ...project,
    characters: project.characters.map((c) => ({
      ...c,
      referenceImageUrl: toMediaUrl(c.referenceImagePath, 'http'),
    })),
    scenes: project.scenes.map((s) => ({
      ...s,
      videoUrl: toMediaUrl(s.videoPath, 'http'),
      imageUrl: toMediaUrl(s.imagePath, 'http'),
      audioUrl: toMediaUrl(s.audioPath, 'http'),
    })),
  };
}

function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.srt') return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

export function studioBackendPlugin(): Plugin {
  const latestRenderState = new Map<string, RenderProgressEvent>();

  return {
    name: 'flow-studio-backend',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          next();
          return;
        }

        const urlObj = new URL(req.url, 'http://127.0.0.1');
        const pathname = urlObj.pathname;

        try {
          // Stream local project media (MP4 / MP3 / PNG / SRT) with Range support for video seeking
          if (pathname === '/api/media' && req.method === 'GET') {
            const filePath = urlObj.searchParams.get('path');
            const download = urlObj.searchParams.get('download') === '1';
            if (!filePath || !fs.existsSync(filePath)) {
              res.statusCode = 404;
              res.end('File not found');
              return;
            }
            const stat = fs.statSync(filePath);
            const mime = guessMime(filePath);
            res.setHeader('Content-Type', mime);
            res.setHeader('Accept-Ranges', 'bytes');
            if (download) {
              res.setHeader(
                'Content-Disposition',
                `attachment; filename="${path.basename(filePath)}"`
              );
            }
            const range = req.headers.range;
            if (range) {
              const parts = range.replace(/bytes=/, '').split('-');
              const start = parseInt(parts[0], 10);
              const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
              res.statusCode = 206;
              res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
              res.setHeader('Content-Length', end - start + 1);
              fs.createReadStream(filePath, { start, end }).pipe(res);
            } else {
              res.setHeader('Content-Length', stat.size);
              fs.createReadStream(filePath).pipe(res);
            }
            return;
          }

          if (pathname === '/api/health' && req.method === 'GET') {
            const ffmpegPath = resolveFfmpegPath();
            const ffprobePath = resolveFfprobePath();
            return sendJson(res, 200, {
              ffmpegAvailable: fs.existsSync(ffmpegPath),
              ffmpegPath,
              ffprobeAvailable: fs.existsSync(ffprobePath),
              edgeTtsAvailable: true,
              isElectron: false,
              platform: `${process.platform}-live-studio`,
              projectsDir: getBaseDataDir(),
            });
          }

          if (pathname === '/api/voices' && req.method === 'GET') {
            return sendJson(res, 200, CURATED_VOICES);
          }

          if (pathname === '/api/settings' && req.method === 'GET') {
            return sendJson(res, 200, loadSettings());
          }
          if (pathname === '/api/settings' && req.method === 'POST') {
            const body = await readJsonBody<Partial<AppSettings>>(req);
            return sendJson(res, 200, saveSettings(body));
          }
          if (pathname === '/api/test-gemini' && req.method === 'POST') {
            const body = await readJsonBody<AppSettings>(req);
            return sendJson(res, 200, await testGeminiConnection(body));
          }
          if (pathname === '/api/test-fal' && req.method === 'POST') {
            const body = await readJsonBody<AppSettings>(req);
            return sendJson(res, 200, await testFalConnection(body));
          }

          if (pathname === '/api/projects' && req.method === 'GET') {
            return sendJson(res, 200, listProjects().map(hydrateHttpMediaUrls));
          }
          if (pathname === '/api/projects/create' && req.method === 'POST') {
            const body = await readJsonBody<{ name?: string }>(req);
            const created = saveProject(createEmptyProject(body.name));
            return sendJson(res, 200, hydrateHttpMediaUrls(created));
          }
          if (pathname === '/api/projects/save' && req.method === 'POST') {
            const body = await readJsonBody<StoryProject>(req);
            const saved = saveProject(body);
            return sendJson(res, 200, hydrateHttpMediaUrls(saved));
          }
          if (pathname === '/api/projects/delete' && req.method === 'POST') {
            const body = await readJsonBody<{ projectId: string }>(req);
            return sendJson(res, 200, { ok: deleteProject(body.projectId) });
          }

          if (pathname === '/api/generate-story' && req.method === 'POST') {
            const body = await readJsonBody<GenerateStoryRequest>(req);
            const settings = loadSettings();
            return sendJson(res, 200, await generateStoryWithGemini(body, settings));
          }

          if (pathname === '/api/generate-portrait' && req.method === 'POST') {
            const body = await readJsonBody<{
              projectId: string;
              character: CharacterProfile;
              style: StoryProject['style'];
              styleBible: string;
            }>(req);
            const settings = loadSettings();
            const projDir = getProjectDir(body.projectId);
            const outPath = path.join(projDir, 'characters', `${body.character.id}.png`);
            const prompt = compileCharacterReferencePrompt(body.character, body.style, body.styleBible);

            let generated = false;
            if (settings.geminiApiKey?.trim()) {
              try {
                await generateImageWithGemini(prompt, '1:1', outPath, settings);
                generated = true;
              } catch {
                // fallback
              }
            }
            if (!generated && settings.falApiKey?.trim()) {
              try {
                await generateImageWithFal(prompt, '1:1', body.character.seed, outPath, settings);
                generated = true;
              } catch {
                // fallback
              }
            }
            if (!generated) {
              await generateImageWithPollinations(prompt, '1:1', body.character.seed, outPath);
            }
            return sendJson(res, 200, {
              referenceImagePath: outPath,
              referenceImageUrl: toMediaUrl(outPath, 'http'),
            });
          }

          if (pathname === '/api/generate-clip' && req.method === 'POST') {
            const body = await readJsonBody<{
              project: StoryProject;
              sceneId: string;
              demoMode?: boolean;
            }>(req);
            const settings = loadSettings();
            const scene = body.project.scenes.find((s) => s.id === body.sceneId);
            if (!scene) throw new Error('Scene not found.');
            const projDir = getProjectDir(body.project.id);
            const videoOut = path.join(projDir, 'clips', `${scene.id}.mp4`);
            const imageOut = path.join(projDir, 'images', `${scene.id}.png`);
            const { prompt, lockedCharacters } = compileScenePrompt(
              scene,
              body.project.characters,
              body.project.style,
              body.project.styleBible
            );
            const refChar = lockedCharacters.find(
              (c) => c.referenceImagePath && fs.existsSync(c.referenceImagePath)
            );
            const refImagePath =
              scene.imagePath && fs.existsSync(scene.imagePath)
                ? scene.imagePath
                : refChar?.referenceImagePath;

            if (body.demoMode) {
              await generateDemoMotionClip(
                videoOut,
                scene.audioDurationSec || scene.durationSec || 5,
                body.project.aspectRatio,
                scene.index,
                body.project.exportConfig.fps
              );
              return sendJson(res, 200, {
                videoPath: videoOut,
                videoUrl: toMediaUrl(videoOut, 'http'),
              });
            }

            if (scene.provider === 'free-ai-motion' || scene.provider === 'image-kenburns') {
              let imgReady = false;
              if (scene.provider === 'image-kenburns' && settings.geminiApiKey?.trim()) {
                try {
                  await generateImageWithGemini(prompt, body.project.aspectRatio, imageOut, settings);
                  imgReady = true;
                } catch {
                  // fallback
                }
              }
              if (!imgReady && scene.provider === 'image-kenburns' && settings.falApiKey?.trim()) {
                try {
                  await generateImageWithFal(
                    prompt,
                    body.project.aspectRatio,
                    lockedCharacters[0]?.seed,
                    imageOut,
                    settings
                  );
                  imgReady = true;
                } catch {
                  // fallback
                }
              }
              if (!imgReady) {
                await generateImageWithPollinations(
                  prompt,
                  body.project.aspectRatio,
                  lockedCharacters[0]?.seed,
                  imageOut
                );
              }
              await renderImageToMotionClip(
                imageOut,
                videoOut,
                scene.audioDurationSec || scene.durationSec || 5,
                body.project.aspectRatio,
                body.project.exportConfig.fps,
                scene.index % 2 === 0 ? 'in' : 'out'
              );
              return sendJson(res, 200, {
                imagePath: imageOut,
                imageUrl: toMediaUrl(imageOut, 'http'),
                videoPath: videoOut,
                videoUrl: toMediaUrl(videoOut, 'http'),
              });
            }

            if (scene.provider === 'fal-kling' || scene.provider === 'fal-wan') {
              await generateVideoWithFal(
                prompt,
                body.project.aspectRatio,
                scene.durationSec,
                scene.provider,
                videoOut,
                settings,
                refImagePath
              );
              return sendJson(res, 200, {
                videoPath: videoOut,
                videoUrl: toMediaUrl(videoOut, 'http'),
              });
            }

            await generateVideoWithVeo(
              prompt,
              body.project.aspectRatio,
              scene.durationSec,
              videoOut,
              settings,
              refImagePath
            );
            return sendJson(res, 200, {
              videoPath: videoOut,
              videoUrl: toMediaUrl(videoOut, 'http'),
            });
          }

          if (pathname === '/api/generate-voiceover' && req.method === 'POST') {
            const body = await readJsonBody<{
              projectId: string;
              scene: SceneItem;
              voiceId: string;
              rate: string;
              pitch: string;
            }>(req);
            const projDir = getProjectDir(body.projectId);
            const outPath = path.join(projDir, 'audio', `${body.scene.id}.mp3`);
            const result = await synthesizeVoiceover(
              body.scene.narration,
              body.voiceId,
              outPath,
              body.rate,
              body.pitch
            );
            return sendJson(res, 200, {
              audioPath: result.audioPath,
              audioUrl: toMediaUrl(result.audioPath, 'http'),
              audioDurationSec: result.durationSec,
              usedFallback: result.usedFallback,
            });
          }

          if (pathname === '/api/upload-file' && req.method === 'POST') {
            const body = await readJsonBody<{
              projectId: string;
              subfolder: 'characters' | 'clips' | 'images' | 'audio';
              fileName: string;
              dataBase64: string;
            }>(req);
            const projDir = getProjectDir(body.projectId);
            const safeName = `${Date.now()}_${body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
            const dest = path.join(projDir, body.subfolder, safeName);
            fs.writeFileSync(dest, Buffer.from(body.dataBase64, 'base64'));
            return sendJson(res, 200, {
              filePath: dest,
              fileUrl: toMediaUrl(dest, 'http'),
              fileName: body.fileName,
            });
          }

          if (pathname === '/api/render-status' && req.method === 'GET') {
            const projectId = urlObj.searchParams.get('projectId') || '';
            return sendJson(res, 200, latestRenderState.get(projectId) || null);
          }

          if (pathname === '/api/export-video' && req.method === 'POST') {
            const project = await readJsonBody<StoryProject>(req);
            const settings = loadSettings();
            const projDir = getProjectDir(project.id);
            const outDir = settings.defaultOutputDir || path.join(projDir, 'exports');

            const result = await exportFinalProjectVideo(project, projDir, outDir, (evt) => {
              latestRenderState.set(project.id, evt);
            });
            const updated = saveProject({ ...project, lastExportPath: result.outputPath });
            return sendJson(res, 200, {
              ...result,
              project: hydrateHttpMediaUrls(updated),
              videoUrl: toMediaUrl(result.outputPath, 'http'),
              downloadUrl: `${toMediaUrl(result.outputPath, 'http')}&download=1`,
            });
          }

          return sendJson(res, 404, { error: `Unknown endpoint: ${pathname}` });
        } catch (err) {
          return sendJson(res, 500, {
            error: err instanceof Error ? err.message : 'Internal server error',
          });
        }
      });
    },
  };
}
