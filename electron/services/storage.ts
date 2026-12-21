import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { v4 as uuidv4 } from 'uuid';
import type { AppSettings, StoryProject } from '../../src/shared/types';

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

export function getProjectDir(projectId: string, customDir?: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.join(getProjectsRoot(customDir), safeId);
  fs.mkdirSync(path.join(dir, 'characters'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'clips'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'exports'), { recursive: true });
  return dir;
}

export function getDefaultSettings(customDir?: string): AppSettings {
  const exportsDir = path.join(getBaseDataDir(customDir), 'exports');
  fs.mkdirSync(exportsDir, { recursive: true });
  return {
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: 'gemini-3.5-flash-lite',
    veoModel: 'gemini-omni-1.2-flash',
    imagenModel: 'gemini-nano-banana-3',
    falApiKey: process.env.FAL_KEY || '',
    falVideoModel: 'fal-ai/kling-video/v2.1/standard/image-to-video',
    falImageModel: 'fal-ai/flux/schnell',
    defaultOutputDir: exportsDir,
  };
}

const RETIRED_MODEL_UPGRADES: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash': 'gemini-3.5-flash-lite',
  'gemini-1.5-flash': 'gemini-3.5-flash-lite',
  'veo-3.0-generate-001': 'gemini-omni-1.2-flash',
  'veo-3.1-generate-preview': 'gemini-omni-1.2-flash',
  'veo-3.1-fast-generate-preview': 'gemini-omni-1.2-flash',
  'veo-3.1-lite-generate-preview': 'gemini-omni-1.2-flash',
  'imagen-3.0-generate-002': 'gemini-nano-banana-3',
  'imagen-4.0-generate-001': 'gemini-nano-banana-3',
};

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
    let migrated = false;
    if (RETIRED_MODEL_UPGRADES[merged.geminiModel]) {
      merged.geminiModel = RETIRED_MODEL_UPGRADES[merged.geminiModel];
      migrated = true;
    }
    if (RETIRED_MODEL_UPGRADES[merged.veoModel]) {
      merged.veoModel = RETIRED_MODEL_UPGRADES[merged.veoModel];
      migrated = true;
    }
    if (RETIRED_MODEL_UPGRADES[merged.imagenModel]) {
      merged.imagenModel = RETIRED_MODEL_UPGRADES[merged.imagenModel];
      migrated = true;
    }
    if (migrated) {
      fs.writeFileSync(settingsPath, JSON.stringify(merged, null, 2), 'utf-8');
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Partial<AppSettings>, customDir?: string): AppSettings {
  const current = loadSettings(customDir);
  const merged: AppSettings = { ...current, ...settings };
  const settingsPath = path.join(getBaseDataDir(customDir), 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

export function createEmptyProject(name = 'Untitled Story'): StoryProject {
  const now = new Date().toISOString();
  const id = `proj_${uuidv4().slice(0, 8)}`;
  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
    topic: '',
    language: 'Hinglish',
    style: 'cinematic-realism',
    aspectRatio: '9:16',
    targetSceneCount: 5,
    defaultSceneDuration: 5,
    logline: '',
    styleBible: '',
    characters: [],
    scenes: [],
    audio: {
      voiceId: 'hi-IN-MadhurNeural',
      rate: '+0%',
      pitch: '+0Hz',
      bgmVolume: 0.18,
      normalizeAudio: true,
    },
    subtitles: {
      enabled: true,
      burnIn: true,
      preset: 'reels-bold',
      fontSize: 44,
      position: 'bottom',
      maxCharsPerLine: 28,
    },
    exportConfig: {
      resolution: '1080p',
      fps: 30,
      transition: 'crossfade',
      transitionDurationSec: 0.4,
      watermarkEnabled: false,
      watermarkType: 'text',
      watermarkText: 'Flow Video Studio',
      watermarkOpacity: 0.65,
      watermarkPosition: 'bottom-right',
      exportSrt: true,
      outputFileName: 'final_story_export.mp4',
    },
  };
}

export function listProjects(customDir?: string): StoryProject[] {
  const root = getProjectsRoot(customDir);
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const projects: StoryProject[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jsonPath = path.join(root, entry.name, 'project.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as StoryProject;
        projects.push(parsed);
      } catch {
        // Ignore corrupted project file
      }
    }
  }
  projects.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return projects;
}

export function saveProject(project: StoryProject, customDir?: string): StoryProject {
  const dir = getProjectDir(project.id, customDir);
  const updated: StoryProject = {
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

export function toMediaUrl(filePath: string | undefined, mode: 'electron' | 'http' = 'electron'): string | undefined {
  if (!filePath) return undefined;
  const encoded = encodeURIComponent(filePath);
  if (mode === 'http') {
    return `/api/media?path=${encoded}`;
  }
  return `flow-media://local?path=${encoded}`;
}
