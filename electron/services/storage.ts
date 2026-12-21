import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { v4 as uuidv4 } from 'uuid';
import type { AppSettings, FlowCharacter, FlowProject } from '../../src/shared/types';
import { FICTIONAL_MANDATE_DEFAULT } from '../../src/lib/storyboardParser';

export function getBaseDataDir(customDir?: string): string {
  const base =
    customDir ||
    process.env.FLOW_STUDIO_DATA_DIR ||
    path.join(os.homedir(), 'FlowVideoStudio');
  fs.mkdirSync(base, { recursive: true });
  return base;
}

export function getProjectsRoot(customDir?: string): string {
  const dir = path.join(getBaseDataDir(customDir), 'projects');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getGlobalLibraryDir(customDir?: string): string {
  const dir = path.join(getBaseDataDir(customDir), 'library', 'characters');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDefaultDownloadsRoot(customDir?: string): string {
  const dir = path.join(getBaseDataDir(customDir), 'downloads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getProjectDir(projectId: string, customDir?: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.join(getProjectsRoot(customDir), safeId);
  fs.mkdirSync(path.join(dir, 'clips'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'exports'), { recursive: true });
  return dir;
}

export function getDefaultSettings(customDir?: string): AppSettings {
  const base = getBaseDataDir(customDir);
  const exportsDir = path.join(base, 'exports');
  const downloadsDir = path.join(base, 'downloads');
  fs.mkdirSync(exportsDir, { recursive: true });
  fs.mkdirSync(downloadsDir, { recursive: true });
  return {
    bridgePort: 4789,
    defaultDownloadDir: downloadsDir,
    defaultOutputDir: exportsDir,
    shotTimeoutSec: 300,
    characterTimeoutSec: 240,
    downloadQuality: '1080p',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: 'gemini-3.5-flash-lite',
  };
}

export function loadSettings(customDir?: string): AppSettings {
  const settingsPath = path.join(getBaseDataDir(customDir), 'settings.json');
  const defaults = getDefaultSettings(customDir);
  if (!fs.existsSync(settingsPath)) {
    fs.writeFileSync(settingsPath, JSON.stringify(defaults, null, 2), 'utf-8');
    return defaults;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf-8')) as Partial<AppSettings>;
    const merged: AppSettings = { ...defaults, ...raw };
    if (merged.geminiModel === 'gemini-2.5-flash') {
      merged.geminiModel = 'gemini-3.5-flash-lite';
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(partial: Partial<AppSettings>, customDir?: string): AppSettings {
  const merged = { ...loadSettings(customDir), ...partial };
  const settingsPath = path.join(getBaseDataDir(customDir), 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

export function createEmptyProject(name = 'New Story', customDir?: string): FlowProject {
  const now = new Date().toISOString();
  const id = `story_${uuidv4().slice(0, 8)}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'new_story';
  const downloadFolder = path.join(getDefaultDownloadsRoot(customDir), slug);
  fs.mkdirSync(downloadFolder, { recursive: true });

  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
    rawStoryInput: '',
    step1RawText: '',
    step2RawText: '',
    fictionalMandatePrefix: FICTIONAL_MANDATE_DEFAULT,
    aspectRatio: '16:9',
    downloadFolder,
    characters: [],
    environments: [],
    shots: [],
    audio: {
      keepClipAudio: true,
      bgmVolume: 0.25,
      autoDucking: true,
      normalizeAudio: true,
    },
    subtitles: {
      enabled: true,
      burnIn: true,
      showSpeakerBadge: true,
      preset: 'cinema-box',
      fontSize: 40,
      position: 'bottom',
      maxCharsPerLine: 42,
    },
    watermark: {
      enabled: false,
      type: 'text',
      text: 'Flow Video Studio',
      opacity: 0.65,
      motion: 'bounce',
      speed: 3,
      position: 'bottom-right',
    },
    exportConfig: {
      resolution: '1080p',
      fps: 30,
      aspectRatio: '16:9',
      transition: 'crossfade',
      transitionDurationSec: 0.35,
      exportSrt: true,
      outputFileName: `${slug}_final.mp4`,
      downloadQuality: '1080p',
    },
  };
}

export function listProjects(customDir?: string): FlowProject[] {
  const root = getProjectsRoot(customDir);
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const projects: FlowProject[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jsonPath = path.join(root, entry.name, 'project.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as Partial<FlowProject>;
        // Skip incompatible legacy v1 project schemas cleanly
        if (!Array.isArray(parsed.shots)) continue;
        projects.push(parsed as FlowProject);
      } catch {
        // Ignore corrupted project file
      }
    }
  }
  projects.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return projects;
}

export function saveProject(project: FlowProject, customDir?: string): FlowProject {
  const dir = getProjectDir(project.id, customDir);
  if (project.downloadFolder) {
    fs.mkdirSync(project.downloadFolder, { recursive: true });
  }
  const updated: FlowProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

export function deleteProject(projectId: string, customDir?: string): boolean {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.join(getProjectsRoot(customDir), safeId);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }
  return false;
}

/* ===== GLOBAL CHARACTER LIBRARY ===== */
export function listLibraryCharacters(customDir?: string): FlowCharacter[] {
  const libDir = getGlobalLibraryDir(customDir);
  const files = fs.readdirSync(libDir).filter((f) => f.endsWith('.json'));
  const chars: FlowCharacter[] = [];
  for (const f of files) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(libDir, f), 'utf-8')) as FlowCharacter;
      chars.push(c);
    } catch {
      // ignore
    }
  }
  return chars.sort((a, b) => a.name.localeCompare(b.name));
}

export function saveLibraryCharacter(char: FlowCharacter, customDir?: string): FlowCharacter {
  const libDir = getGlobalLibraryDir(customDir);
  const safeName = char.name.replace(/[^a-zA-Z0-9_-]/g, '_') || char.id;
  const jsonPath = path.join(libDir, `${safeName}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(char, null, 2), 'utf-8');
  return char;
}

export function deleteLibraryCharacter(charNameOrId: string, customDir?: string): boolean {
  const libDir = getGlobalLibraryDir(customDir);
  const files = fs.readdirSync(libDir).filter((f) => f.endsWith('.json'));
  for (const f of files) {
    try {
      const full = path.join(libDir, f);
      const c = JSON.parse(fs.readFileSync(full, 'utf-8')) as FlowCharacter;
      if (c.id === charNameOrId || c.name === charNameOrId) {
        fs.unlinkSync(full);
        return true;
      }
    } catch {
      // ignore
    }
  }
  return false;
}

export function saveBase64Asset(
  destPath: string,
  base64OrDataUrl: string
): string {
  const clean = base64OrDataUrl.includes(',')
    ? base64OrDataUrl.slice(base64OrDataUrl.indexOf(',') + 1)
    : base64OrDataUrl;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, Buffer.from(clean, 'base64'));
  return destPath;
}

export function toMediaUrl(filePath: string | undefined, mode: 'electron' | 'http' = 'electron'): string | undefined {
  if (!filePath) return undefined;
  const encoded = encodeURIComponent(filePath);
  if (mode === 'http') {
    return `/api/media?path=${encoded}`;
  }
  return `flow-media://local?path=${encoded}`;
}
