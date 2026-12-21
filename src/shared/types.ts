export type AspectRatio = '16:9' | '9:16' | '1:1';

export type VisualStyle =
  | 'cinematic-realism'
  | 'pixar-3d'
  | 'anime-film'
  | 'mythological-epic'
  | 'noir-thriller'
  | 'documentary';

export type VideoProvider = 'free-ai-motion' | 'veo' | 'fal-kling' | 'fal-wan' | 'image-kenburns' | 'local';

export type AssetStatus = 'idle' | 'queued' | 'generating' | 'downloading' | 'ready' | 'error';

export type SubtitleStylePreset = 'reels-bold' | 'cinema-classic' | 'minimal-clean';

export type TransitionType = 'cut' | 'crossfade' | 'fade-black';

export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type StudioStage = 'story' | 'characters' | 'scenes' | 'audio' | 'export';

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  ageAppearance: string;
  faceAndHair: string;
  outfitAndColors: string;
  distinctiveTraits: string;
  /** Exact locked descriptor injected verbatim into every scene prompt where this character appears */
  lockedPromptDNA: string;
  consistencyLocked: boolean;
  seed: number;
  referenceImagePath?: string;
  referenceImageUrl?: string;
  status: AssetStatus;
  error?: string;
}

export interface SceneItem {
  id: string;
  index: number;
  title: string;
  durationSec: number;
  narration: string;
  visualPrompt: string;
  cameraMovement: string;
  lightingMood: string;
  characterIds: string[];
  /** Optional manual override for the compiled prompt */
  customCompiledPrompt?: string;
  provider: VideoProvider;
  /** Local file path to downloaded or imported video clip */
  videoPath?: string;
  videoUrl?: string;
  /** Local file path to generated or imported keyframe image */
  imagePath?: string;
  imageUrl?: string;
  /** Local file path to Edge TTS voiceover mp3 */
  audioPath?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  videoStatus: AssetStatus;
  audioStatus: AssetStatus;
  progress: number;
  error?: string;
}

export interface AudioConfig {
  voiceId: string;
  rate: string; // e.g. '+0%', '+10%', '-5%'
  pitch: string; // e.g. '+0Hz'
  bgmPath?: string;
  bgmName?: string;
  bgmVolume: number; // 0 to 1, default 0.18
  normalizeAudio: boolean;
}

export interface SubtitleConfig {
  enabled: boolean;
  burnIn: boolean;
  preset: SubtitleStylePreset;
  fontSize: number;
  position: 'bottom' | 'center';
  maxCharsPerLine: number;
}

export interface ExportConfig {
  resolution: '720p' | '1080p' | '4k';
  fps: 24 | 30;
  transition: TransitionType;
  transitionDurationSec: number;
  watermarkEnabled: boolean;
  watermarkType: 'text' | 'image';
  watermarkText: string;
  watermarkImagePath?: string;
  watermarkOpacity: number; // 0.1 - 1.0
  watermarkPosition: WatermarkPosition;
  exportSrt: boolean;
  outputFileName: string;
}

export interface StoryProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  topic: string;
  language: 'Hindi' | 'Hinglish' | 'English';
  style: VisualStyle;
  aspectRatio: AspectRatio;
  targetSceneCount: number;
  defaultSceneDuration: number;
  logline: string;
  styleBible: string;
  characters: CharacterProfile[];
  scenes: SceneItem[];
  audio: AudioConfig;
  subtitles: SubtitleConfig;
  exportConfig: ExportConfig;
  lastExportPath?: string;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  veoModel: string;
  imagenModel: string;
  falApiKey: string;
  falVideoModel: string;
  falImageModel: string;
  defaultOutputDir: string;
}

export interface GenerateStoryRequest {
  topic: string;
  language: 'Hindi' | 'Hinglish' | 'English';
  style: VisualStyle;
  aspectRatio: AspectRatio;
  sceneCount: number;
  sceneDuration: number;
}

export interface GenerateStoryResult {
  name: string;
  logline: string;
  styleBible: string;
  characters: Omit<CharacterProfile, 'status'>[];
  scenes: Omit<SceneItem, 'videoStatus' | 'audioStatus' | 'progress'>[];
  usedMock?: boolean;
}

export interface RenderProgressEvent {
  projectId: string;
  stage: 'preparing' | 'clips' | 'audio' | 'subtitles' | 'merging' | 'done' | 'error';
  percent: number;
  message: string;
  outputPath?: string;
  logLine?: string;
}

export interface TtsVoiceOption {
  id: string;
  label: string;
  locale: string;
  gender: 'Male' | 'Female';
}

export interface SystemHealth {
  ffmpegAvailable: boolean;
  ffmpegPath: string;
  ffprobeAvailable: boolean;
  edgeTtsAvailable: boolean;
  isElectron: boolean;
  platform: string;
  projectsDir: string;
}
