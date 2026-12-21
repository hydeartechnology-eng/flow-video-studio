import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type {
  AppSettings,
  EngineLogEntry,
  FlowCharacter,
  FlowProject,
  RenderProgressEvent,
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
} from '../electron/services/storage';
import {
  exportFlowProjectVideo,
  generateDemoMotionClip,
  probeDurationSec,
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

function hydrateProjectHttp(project: FlowProject): FlowProject {
  return {
    ...project,
    characters: project.characters.map((c) => ({
      ...c,
      portraitUrl: toMediaUrl(c.portraitPath, 'http'),
      bodySheetUrl: toMediaUrl(c.bodySheetPath, 'http'),
    })),
    shots: project.shots.map((s) => ({
      ...s,
      videoUrl: toMediaUrl(s.videoPath, 'http'),
    })),
  };
}

function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.srt') return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

export function studioBackendPlugin(): Plugin {
  const renderState = new Map<string, RenderProgressEvent>();
  const recentLogs: EngineLogEntry[] = [];

  return {
    name: 'flow-studio-backend-v2',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          next();
          return;
        }
        const urlObj = new URL(req.url, 'http://127.0.0.1');
        const pathname = urlObj.pathname;

        try {
          if (pathname === '/api/media' && req.method === 'GET') {
            const filePath = urlObj.searchParams.get('path');
            const download = urlObj.searchParams.get('download') === '1';
            if (!filePath || !fs.existsSync(filePath)) {
              res.statusCode = 404;
              res.end('File not found');
              return;
            }
            const stat = fs.statSync(filePath);
            res.setHeader('Content-Type', guessMime(filePath));
            res.setHeader('Accept-Ranges', 'bytes');
            if (download) {
              res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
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
              isElectron: false,
              platform: `${process.platform}-preview`,
              projectsDir: getBaseDataDir(),
              extensionDir: path.resolve(process.cwd(), 'chrome-extension'),
            });
          }

          if (pathname === '/api/bridge-status' && req.method === 'GET') {
            return sendJson(res, 200, {
              bridgeListening: true,
              bridgePort: 4789,
              extensionConnected: false,
              debuggerAttached: false,
            });
          }

          if (pathname === '/api/settings' && req.method === 'GET') return sendJson(res, 200, loadSettings());
          if (pathname === '/api/settings' && req.method === 'POST') {
            return sendJson(res, 200, saveSettings(await readJsonBody<Partial<AppSettings>>(req)));
          }

          if (pathname === '/api/projects' && req.method === 'GET') {
            return sendJson(res, 200, listProjects().map(hydrateProjectHttp));
          }
          if (pathname === '/api/projects/create' && req.method === 'POST') {
            const body = await readJsonBody<{ name?: string }>(req);
            return sendJson(res, 200, hydrateProjectHttp(saveProject(createEmptyProject(body.name))));
          }
          if (pathname === '/api/projects/save' && req.method === 'POST') {
            const body = await readJsonBody<FlowProject>(req);
            return sendJson(res, 200, hydrateProjectHttp(saveProject(body)));
          }
          if (pathname === '/api/projects/delete' && req.method === 'POST') {
            const body = await readJsonBody<{ projectId: string }>(req);
            return sendJson(res, 200, { ok: deleteProject(body.projectId) });
          }

          if (pathname === '/api/library' && req.method === 'GET') {
            return sendJson(res, 200, listLibraryCharacters());
          }
          if (pathname === '/api/library/save' && req.method === 'POST') {
            return sendJson(res, 200, saveLibraryCharacter(await readJsonBody<FlowCharacter>(req)));
          }
          if (pathname === '/api/library/delete' && req.method === 'POST') {
            const body = await readJsonBody<{ idOrName: string }>(req);
            return sendJson(res, 200, { ok: deleteLibraryCharacter(body.idOrName) });
          }

          if (pathname === '/api/generate-shot' && req.method === 'POST') {
            const body = await readJsonBody<{ project: FlowProject; shotId: string; demoMode?: boolean }>(req);
            const shot = body.project.shots.find((s) => s.id === body.shotId);
            if (!shot) throw new Error('Shot not found.');
            if (!body.demoMode) {
              throw new Error('Live Google Flow Chrome Extension automation runs in the installed Windows Desktop App (.exe). Use Demo Clip here to test FFmpeg merging.');
            }
            const folder = body.project.downloadFolder || path.join(getProjectDir(body.project.id), 'clips');
            fs.mkdirSync(folder, { recursive: true });
            const outPath = path.join(folder, `${shot.id}.mp4`);
            await generateDemoMotionClip(outPath, shot.durationSec || 5, body.project.aspectRatio, shot.index, 24);
            const stat = fs.statSync(outPath);
            const dur = await probeDurationSec(outPath);
            return sendJson(res, 200, {
              videoPath: outPath,
              videoUrl: toMediaUrl(outPath, 'http'),
              actualDurationSec: Number(dur.toFixed(2)),
              fileSizeBytes: stat.size,
            });
          }

          if (pathname === '/api/render-status' && req.method === 'GET') {
            const projectId = urlObj.searchParams.get('projectId') || '';
            return sendJson(res, 200, renderState.get(projectId) || null);
          }

          if (pathname === '/api/export-video' && req.method === 'POST') {
            const project = await readJsonBody<FlowProject>(req);
            const settings = loadSettings();
            const projDir = getProjectDir(project.id);
            const outDir = settings.defaultOutputDir || path.join(projDir, 'exports');
            const result = await exportFlowProjectVideo(project, projDir, outDir, (evt) => {
              renderState.set(project.id, evt);
            });
            const saved = saveProject({ ...project, lastExportPath: result.outputPath });
            return sendJson(res, 200, {
              ...result,
              project: hydrateProjectHttp(saved),
              videoUrl: toMediaUrl(result.outputPath, 'http'),
            });
          }

          if (pathname === '/api/logs' && req.method === 'GET') {
            return sendJson(res, 200, recentLogs);
          }

          return sendJson(res, 404, { error: `Unknown endpoint: ${pathname}` });
        } catch (err) {
          return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal error' });
        }
      });
    },
  };
}
