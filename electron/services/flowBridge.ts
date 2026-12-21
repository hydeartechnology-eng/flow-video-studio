import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type {
  BridgeStatus,
  EngineLogEntry,
  FlowCharacter,
  FlowShot,
} from '../../src/shared/types';
import { getGlobalLibraryDir, saveBase64Asset, saveLibraryCharacter } from './storage';
import { probeDurationSec } from './ffmpegService';

export type BridgeCommandType =
  | 'create_character'
  | 'upload_character'
  | 'generate_shot'
  | 'ping_flow_tab';

export interface BridgeCommand {
  id: string;
  type: BridgeCommandType;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface BridgeCommandResult {
  commandId: string;
  ok: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

interface PendingResolver {
  command: BridgeCommand;
  resolve: (res: BridgeCommandResult) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

function nowTimeStr(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const s = Buffer.concat(chunks).toString('utf-8');
        resolve(s ? (JSON.parse(s) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Local HTTP Bridge Server connecting the Electron Desktop App with the
 * Flow Video Studio Chrome Extension (`chrome.debugger` CDP on flow.google.com).
 */
export class FlowBridgeServer {
  private server: http.Server | null = null;
  private port: number;
  private queue: BridgeCommand[] = [];
  private inflight = new Map<string, PendingResolver>();
  private paused = false;
  private stopRequested = false;

  private lastHeartbeatMs = 0;
  private activeFlowTabUrl?: string;
  private activeFlowProjectId?: string;
  private debuggerAttached = false;
  private chromeVersion?: string;

  private logListeners = new Set<(entry: EngineLogEntry) => void>();
  private statusListeners = new Set<(status: BridgeStatus) => void>();

  constructor(port = 4789) {
    this.port = port;
  }

  onLog(cb: (entry: EngineLogEntry) => void): () => void {
    this.logListeners.add(cb);
    return () => this.logListeners.delete(cb);
  }

  onStatus(cb: (status: BridgeStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  emitLog(scope: EngineLogEntry['scope'], level: EngineLogEntry['level'], message: string) {
    const entry: EngineLogEntry = {
      id: uuidv4().slice(0, 8),
      time: nowTimeStr(),
      scope,
      level,
      message,
    };
    this.logListeners.forEach((cb) => cb(entry));
  }

  getStatus(): BridgeStatus {
    const connected = Date.now() - this.lastHeartbeatMs < 8000;
    return {
      bridgeListening: Boolean(this.server?.listening),
      bridgePort: this.port,
      extensionConnected: connected,
      lastHeartbeatAt: this.lastHeartbeatMs ? new Date(this.lastHeartbeatMs).toISOString() : undefined,
      activeFlowTabUrl: connected ? this.activeFlowTabUrl : undefined,
      activeFlowProjectId: connected ? this.activeFlowProjectId : undefined,
      debuggerAttached: connected ? this.debuggerAttached : false,
      chromeVersion: connected ? this.chromeVersion : undefined,
    };
  }

  private broadcastStatus() {
    const st = this.getStatus();
    this.statusListeners.forEach((cb) => cb(st));
  }

  setPaused(val: boolean) {
    this.paused = val;
    this.emitLog('bridge', 'warn', val ? 'Engine paused by user.' : 'Engine resumed.');
  }

  isPaused(): boolean {
    return this.paused;
  }

  requestStop() {
    this.stopRequested = true;
    this.paused = false;
    this.queue = [];
    for (const [id, pending] of this.inflight.entries()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Automation stopped by user.'));
      this.inflight.delete(id);
    }
    this.emitLog('bridge', 'warn', 'Stop requested — cleared active queue.');
  }

  resetStopFlag() {
    this.stopRequested = false;
    this.paused = false;
  }

  isStopRequested(): boolean {
    return this.stopRequested;
  }

  async waitWhilePaused(): Promise<void> {
    while (this.paused && !this.stopRequested) {
      await new Promise((r) => setTimeout(r, 400));
    }
    if (this.stopRequested) {
      throw new Error('Automation stopped by user.');
    }
  }

  start(): Promise<void> {
    if (this.server?.listening) return Promise.resolve();

    return new Promise((resolve, reject) => {
      this.server = http.createServer(async (req, res) => {
        // Permissive CORS for local Chrome Extension origin
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const urlObj = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
        const send = (code: number, data: unknown) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        try {
          if (urlObj.pathname === '/bridge/status' && req.method === 'GET') {
            return send(200, { ...this.getStatus(), paused: this.paused });
          }

          if (urlObj.pathname === '/bridge/heartbeat' && req.method === 'POST') {
            const body = await readJson(req);
            const wasConnected = Date.now() - this.lastHeartbeatMs < 8000;
            this.lastHeartbeatMs = Date.now();
            this.activeFlowTabUrl = typeof body.activeFlowTabUrl === 'string' ? body.activeFlowTabUrl : undefined;
            this.debuggerAttached = Boolean(body.debuggerAttached);
            this.chromeVersion = typeof body.chromeVersion === 'string' ? body.chromeVersion : undefined;

            const projMatch = this.activeFlowTabUrl?.match(/flow\.google\.com\/project\/([a-zA-Z0-9_-]+)/i);
            this.activeFlowProjectId = projMatch ? projMatch[1] : undefined;

            if (!wasConnected) {
              this.emitLog('bridge', 'ok', 'Chrome Extension connected — Bridge & Chrome Ready.');
            }
            this.broadcastStatus();
            return send(200, { ok: true, paused: this.paused, stopRequested: this.stopRequested });
          }

          if (urlObj.pathname === '/bridge/next-command' && req.method === 'GET') {
            if (this.paused || this.stopRequested) {
              return send(200, { command: null, paused: this.paused, stopRequested: this.stopRequested });
            }
            const nextCmd = this.queue.shift() || null;
            return send(200, { command: nextCmd, paused: this.paused, stopRequested: this.stopRequested });
          }

          if (urlObj.pathname === '/bridge/log' && req.method === 'POST') {
            const body = await readJson(req);
            const scope = (body.scope as EngineLogEntry['scope']) || 'video';
            const level = (body.level as EngineLogEntry['level']) || 'info';
            const message = String(body.message || '');
            if (message) this.emitLog(scope, level, message);
            return send(200, { ok: true });
          }

          if (urlObj.pathname === '/bridge/command-result' && req.method === 'POST') {
            const body = await readJson(req);
            const commandId = String(body.commandId || '');
            const pending = this.inflight.get(commandId);
            if (pending) {
              clearTimeout(pending.timer);
              this.inflight.delete(commandId);
              pending.resolve({
                commandId,
                ok: Boolean(body.ok),
                error: typeof body.error === 'string' ? body.error : undefined,
                data: (body.data as Record<string, unknown>) || {},
              });
            }
            return send(200, { ok: true });
          }

          return send(404, { error: 'Unknown bridge endpoint' });
        } catch (err) {
          return send(500, { error: err instanceof Error ? err.message : 'Bridge error' });
        }
      });

      this.server.on('error', (err) => {
        console.error('[FlowBridge] Server error:', err);
        reject(err);
      });

      this.server.listen(this.port, '127.0.0.1', () => {
        this.emitLog('bridge', 'ok', `Local Flow Bridge listening on http://127.0.0.1:${this.port}`);
        this.broadcastStatus();
        resolve();
      });
    });
  }

  stop() {
    this.requestStop();
    if (this.server) {
      this.server.close();
      this.server = null;
    }
  }

  dispatchCommand(
    type: BridgeCommandType,
    payload: Record<string, unknown>,
    timeoutSec = 300
  ): Promise<BridgeCommandResult> {
    const status = this.getStatus();
    if (!status.extensionConnected) {
      return Promise.reject(
        new Error(
          'Chrome Extension is not connected! Open Tab 6 (Google Flow Automation Hub), load the extension in Chrome, and open your flow.google.com project tab.'
        )
      );
    }

    const command: BridgeCommand = {
      id: `cmd_${uuidv4().slice(0, 8)}`,
      type,
      payload,
      createdAt: Date.now(),
    };

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.inflight.delete(command.id);
        reject(new Error(`Google Flow command "${type}" timed out after ${timeoutSec}s.`));
      }, timeoutSec * 1000);

      this.inflight.set(command.id, { command, resolve, reject, timer });
      this.queue.push(command);
    });
  }

  /**
   * Runs Character Studio automation on Google Flow and caches the character permanently into
   * the local Global Character Library.
   */
  async createCharacterOnFlow(
    char: FlowCharacter,
    timeoutSec = 240
  ): Promise<FlowCharacter> {
    await this.waitWhilePaused();

    if (char.isNarrator) {
      this.emitLog(
        'character',
        'info',
        `'${char.name}' identified as Voice-Over Narrator — auto-bypassing 4-View Body generation to save Flow credits.`
      );
      const cached: FlowCharacter = {
        ...char,
        flowSynced: true,
        status: 'ready',
      };
      saveLibraryCharacter(cached);
      this.emitLog('character', 'ok', `Saved '${char.name}' into Global Character Library.`);
      return cached;
    }

    this.emitLog('character', 'info', `Opening Google Flow Character Studio for '${char.name}' (Voice: ${char.voice})...`);
    const result = await this.dispatchCommand(
      'create_character',
      {
        character: char,
      },
      timeoutSec
    );

    if (!result.ok) {
      throw new Error(result.error || `Failed to create character '${char.name}' in Google Flow.`);
    }

    const libDir = getGlobalLibraryDir();
    const safeName = char.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    let portraitPath = char.portraitPath;
    let bodySheetPath = char.bodySheetPath;

    if (typeof result.data?.portraitDataUrl === 'string') {
      portraitPath = saveBase64Asset(path.join(libDir, `${safeName}_portrait.png`), result.data.portraitDataUrl);
    }
    if (typeof result.data?.bodyDataUrl === 'string') {
      bodySheetPath = saveBase64Asset(path.join(libDir, `${safeName}_body.png`), result.data.bodyDataUrl);
    }

    const updated: FlowCharacter = {
      ...char,
      portraitPath,
      bodySheetPath,
      portraitCached: Boolean(portraitPath && fs.existsSync(portraitPath)),
      bodyCached: Boolean(bodySheetPath && fs.existsSync(bodySheetPath)),
      flowSynced: true,
      status: 'ready',
      error: undefined,
    };

    saveLibraryCharacter(updated);
    this.emitLog(
      'character',
      'ok',
      `'${char.name}' created on Google Flow & cached locally (Portrait: ${updated.portraitCached ? 'Cached' : 'Flow'}, 4-View Body: ${updated.bodyCached ? 'Cached' : 'Flow'}).`
    );
    return updated;
  }

  /**
   * Uploads a locally cached Global Library character image back into the open Google Flow project.
   */
  async uploadCharacterToFlow(char: FlowCharacter, timeoutSec = 180): Promise<void> {
    await this.waitWhilePaused();
    const imgPath = char.bodySheetPath || char.portraitPath;
    if (!imgPath || !fs.existsSync(imgPath)) {
      throw new Error(`No cached reference image found for '${char.name}'. Upload or generate one first.`);
    }
    const b64 = fs.readFileSync(imgPath).toString('base64');
    const ext = path.extname(imgPath).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';

    this.emitLog('character', 'info', `Uploading cached character '${char.name}' into active Google Flow project...`);
    const result = await this.dispatchCommand(
      'upload_character',
      {
        name: char.name,
        description: char.description,
        voice: char.voice,
        imageDataUrl: `data:${mime};base64,${b64}`,
        fileName: path.basename(imgPath),
      },
      timeoutSec
    );

    if (!result.ok) {
      throw new Error(result.error || `Failed to upload '${char.name}' to Google Flow.`);
    }
    this.emitLog('character', 'ok', `'${char.name}' uploaded and locked to active Google Flow canvas!`);
  }

  /**
   * Executes a single Shot on Google Flow via Chrome Extension CDP, intercepts the downloaded MP4,
   * moves it to `<downloadFolder>/<SHOT_ID>.mp4`, and audits playability with FFprobe.
   */
  async generateShotOnFlow(
    shot: FlowShot,
    downloadFolder: string,
    downloadQuality: '720p' | '1080p',
    timeoutSec = 300
  ): Promise<{ videoPath: string; actualDurationSec: number; fileSizeBytes: number }> {
    await this.waitWhilePaused();
    fs.mkdirSync(downloadFolder, { recursive: true });

    this.emitLog('video', 'info', `Running Shot '${shot.id}' — Characters: [${shot.characterNames.join(', ') || 'None'}]`);

    const result = await this.dispatchCommand(
      'generate_shot',
      {
        shotId: shot.id,
        title: shot.title,
        characterNames: shot.characterNames,
        prompt: shot.masterPrompt,
        downloadQuality,
      },
      timeoutSec
    );

    if (!result.ok) {
      throw new Error(result.error || `Google Flow failed to generate shot ${shot.id}.`);
    }

    const destPath = path.join(downloadFolder, `${shot.id}.mp4`);

    // Case 1: Chrome Extension reported the local downloaded file path from chrome.downloads
    if (typeof result.data?.downloadedFilePath === 'string' && fs.existsSync(result.data.downloadedFilePath)) {
      const srcPath = result.data.downloadedFilePath;
      if (path.resolve(srcPath) !== path.resolve(destPath)) {
        fs.copyFileSync(srcPath, destPath);
      }
    } else if (typeof result.data?.videoBase64 === 'string' && result.data.videoBase64.length > 1000) {
      saveBase64Asset(destPath, result.data.videoBase64);
    } else if (typeof result.data?.videoUrl === 'string') {
      const dl = await fetch(result.data.videoUrl);
      if (!dl.ok) throw new Error(`Failed to fetch Flow MP4 URL (${dl.status})`);
      fs.writeFileSync(destPath, Buffer.from(await dl.arrayBuffer()));
    } else {
      throw new Error(`Shot '${shot.id}' finished on Flow, but no downloaded MP4 file was captured.`);
    }

    // Step 5: Audit MP4 streams & playability with FFprobe
    const stat = fs.statSync(destPath);
    this.emitLog('video', 'info', `Step 5: Auditing MP4 streams and playability (${stat.size.toLocaleString()} bytes)...`);
    const dur = await probeDurationSec(destPath);
    if (stat.size < 20000 || dur <= 0.2) {
      throw new Error(`Downloaded MP4 for '${shot.id}' failed playability audit (${stat.size} bytes, ${dur}s).`);
    }

    this.emitLog(
      'video',
      'ok',
      `Shot '${shot.id}' rendered and verified playable! Duration: ${dur.toFixed(1)}s → ${destPath}`
    );

    return {
      videoPath: destPath,
      actualDurationSec: Number(dur.toFixed(2)),
      fileSizeBytes: stat.size,
    };
  }
}
