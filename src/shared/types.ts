export type AspectRatio = '16:9' | '9:16' | '1:1';

export type StudioTab =
  | 'storyboard'
  | 'characters'
  | 'library'
  | 'engine'
  | 'editor'
  | 'hub';

export type ShotStatus = 'queued' | 'running' | 'rendering' | 'downloading' | 'ready' | 'error';

export type FlowVoiceName =
  | 'Puck'
  | 'Fenrir'
  | 'Charon'
  | 'Kore'
  | 'Aoede'
  | 'Achernar'
  | 'Orus'
  | 'Zephyr';

export type SubtitleStylePreset = 'cinema-box' | 'reels-bold' | 'minimal-clean';
export type TransitionType = 'cut' | 'crossfade' | 'fade-black';
export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type WatermarkMotion = 'static' | 'bounce' | 'horizontal-scroll' | 'corner-cycle';

export interface FlowCharacter {
  id: string;
  name: string;
  role: string;
  isNarrator: boolean;
  voice: FlowVoiceName;
  voicePerformance: string;
  sampleDialogue: string;
  description: string;
  turnaroundPrompt: string;
  portraitCached: boolean;
  bodyCached: boolean;
  portraitPath?: string;
  portraitUrl?: string;
  bodySheetPath?: string;
  bodySheetUrl?: string;
  flowSynced: boolean;
  status: 'idle' | 'creating' | 'ready' | 'error';
  error?: string;
}

export interface FlowEnvironment {
  id: string;
  name: string;
  description: string;
}

export interface FlowShot {
  id: string; // e.g. S01_SH01
  index: number;
  title: string;
  speaker: string;
  dialogue: string;
  durationSec: number;
  characterNames: string[];
  environmentName?: string;
  masterPrompt: string;
  status: ShotStatus;
  progress: number;
  videoPath?: string;
  videoUrl?: string;
  actualDurationSec?: number;
  fileSizeBytes?: number;
  error?: string;
}

export interface EngineLogEntry {
  id: string;
  time: string;
  scope: 'character' | 'video' | 'bridge' | 'export';
  level: 'info' | 'ok' | 'warn' | 'error';
  message: string;
}

export interface BridgeStatus {
  bridgeListening: boolean;
  bridgePort: number;
  extensionConnected: boolean;
  lastHeartbeatAt?: string;
  activeFlowTabUrl?: string;
  activeFlowProjectId?: string;
  debuggerAttached: boolean;
  chromeVersion?: string;
}

export interface EditorAudioConfig {
  keepClipAudio: boolean;
  bgmPath?: string;
  bgmName?: string;
  bgmVolume: number; // 0.05 - 0.6
  autoDucking: boolean;
  normalizeAudio: boolean;
}

export interface EditorSubtitleConfig {
  enabled: boolean;
  burnIn: boolean;
  showSpeakerBadge: boolean;
  preset: SubtitleStylePreset;
  fontSize: number;
  position: 'bottom' | 'center';
  maxCharsPerLine: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  type: 'text' | 'image';
  text: string;
  imagePath?: string;
  opacity: number;
  motion: WatermarkMotion;
  speed: number; // 1 to 10
  position: WatermarkPosition;
}

export interface ExportConfig {
  resolution: '720p' | '1080p' | '4k';
  fps: 24 | 30;
  aspectRatio: AspectRatio;
  transition: TransitionType;
  transitionDurationSec: number;
  exportSrt: boolean;
  outputFileName: string;
  downloadQuality: '720p' | '1080p';
}

export interface FlowProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  rawStoryInput: string;
  step1RawText: string;
  step2RawText: string;
  fictionalMandatePrefix: string;
  aspectRatio: AspectRatio;
  downloadFolder: string;
  characters: FlowCharacter[];
  environments: FlowEnvironment[];
  shots: FlowShot[];
  audio: EditorAudioConfig;
  subtitles: EditorSubtitleConfig;
  watermark: WatermarkConfig;
  exportConfig: ExportConfig;
  lastExportPath?: string;
}

export interface AppSettings {
  bridgePort: number;
  defaultDownloadDir: string;
  defaultOutputDir: string;
  shotTimeoutSec: number;
  characterTimeoutSec: number;
  downloadQuality: '720p' | '1080p';
  geminiApiKey: string;
  geminiModel: string;
}

export interface RenderProgressEvent {
  projectId: string;
  stage: 'preparing' | 'clips' | 'audio' | 'subtitles' | 'merging' | 'done' | 'error';
  percent: number;
  message: string;
  outputPath?: string;
  logLine?: string;
}

export interface SystemHealth {
  ffmpegAvailable: boolean;
  ffmpegPath: string;
  ffprobeAvailable: boolean;
  isElectron: boolean;
  platform: string;
  projectsDir: string;
  extensionDir: string;
}
