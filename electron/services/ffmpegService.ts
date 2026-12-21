import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import type {
  AspectRatio,
  ExportConfig,
  RenderProgressEvent,
  SceneItem,
  StoryProject,
  SubtitleConfig,
} from '../../src/shared/types';

export function resolveFfmpegPath(): string {
  try {
    if (typeof ffmpegStatic === 'string' && ffmpegStatic.length > 0) {
      const p = ffmpegStatic.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(p)) return p;
    }
  } catch {
    // Fallback to system ffmpeg
  }
  return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
}

export function resolveFfprobePath(): string {
  try {
    const raw = (ffprobeStatic as { path?: string } | undefined)?.path;
    if (raw) {
      const p = raw.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(p)) return p;
    }
  } catch {
    // Fallback to system ffprobe
  }
  return process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
}

export function getDimensions(
  aspectRatio: AspectRatio,
  resolution: ExportConfig['resolution']
): { width: number; height: number } {
  const base = resolution === '4k' ? 2160 : resolution === '720p' ? 720 : 1080;
  if (aspectRatio === '9:16') {
    const w = resolution === '4k' ? 2160 : resolution === '720p' ? 720 : 1080;
    const h = resolution === '4k' ? 3840 : resolution === '720p' ? 1280 : 1920;
    return { width: w, height: h };
  }
  if (aspectRatio === '1:1') {
    return { width: base, height: base };
  }
  // 16:9
  const w = resolution === '4k' ? 3840 : resolution === '720p' ? 1280 : 1920;
  return { width: w, height: base };
}

function runBin(
  binPath: string,
  args: string[],
  onStderr?: (line: string) => void
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(binPath, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d: Buffer) => {
      stdout += d.toString();
    });
    proc.stderr.on('data', (d: Buffer) => {
      const chunk = d.toString();
      stderr += chunk;
      if (onStderr) {
        for (const line of chunk.split(/\r?\n/)) {
          if (line.trim()) onStderr(line.trim());
        }
      }
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${path.basename(binPath)} exited with code ${code}: ${stderr.slice(-500)}`));
    });
  });
}

export async function probeDurationSec(filePath: string): Promise<number> {
  if (!fs.existsSync(filePath)) return 0;
  try {
    const { stdout } = await runBin(resolveFfprobePath(), [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const val = parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export async function generateSilentAudio(outputPath: string, durationSec: number): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await runBin(resolveFfmpegPath(), [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
    '-t',
    String(Math.max(1, durationSec)),
    '-c:a',
    'libmp3lame',
    '-b:a',
    '128k',
    outputPath,
  ]);
  return outputPath;
}

/**
 * Animates a static image (AI keyframe or imported art) into a smooth Ken Burns MP4 clip.
 */
export async function renderImageToMotionClip(
  imagePath: string,
  outputPath: string,
  durationSec: number,
  aspectRatio: AspectRatio,
  fps = 30,
  zoomDirection: 'in' | 'out' = 'in'
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const { width, height } = getDimensions(aspectRatio, '720p');
  const totalFrames = Math.max(24, Math.round(durationSec * fps));
  const zoomExpr =
    zoomDirection === 'in'
      ? `min(zoom+0.0008,1.14)`
      : `if(lte(zoom,1.0),1.14,max(1.0,zoom-0.0008))`;

  const vf = [
    `scale=${Math.round(width * 1.25)}:${Math.round(height * 1.25)}:force_original_aspect_ratio=increase`,
    `crop=${Math.round(width * 1.25)}:${Math.round(height * 1.25)}`,
    `zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`,
    'format=yuv420p',
  ].join(',');

  await runBin(resolveFfmpegPath(), [
    '-y',
    '-loop',
    '1',
    '-i',
    imagePath,
    '-vf',
    vf,
    '-t',
    String(durationSec),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    outputPath,
  ]);
  return outputPath;
}

/**
 * Creates a sleek cinematic gradient motion placeholder clip via FFmpeg when testing export
 * without external video API keys (Demo Render mode).
 */
export async function generateDemoMotionClip(
  outputPath: string,
  durationSec: number,
  aspectRatio: AspectRatio,
  sceneIndex: number,
  fps = 30
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const { width, height } = getDimensions(aspectRatio, '720p');
  const palettes = [
    '0x141824',
    '0x1c1726',
    '0x132226',
    '0x241914',
    '0x17211a',
    '0x1d1c24',
  ];
  const color = palettes[sceneIndex % palettes.length];
  await runBin(resolveFfmpegPath(), [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `color=c=${color}:s=${width}x${height}:r=${fps}:d=${durationSec}`,
    '-vf',
    `vignette=PI/4,noise=alls=6:allf=t+u,format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    outputPath,
  ]);
  return outputPath;
}

function escapeFfmpegFilterPath(filePath: string): string {
  // FFmpeg filtergraph escaping for Windows & Unix paths
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

function generateWatermarkAss(
  text: string,
  position: ExportConfig['watermarkPosition'],
  opacity: number,
  width: number,
  height: number,
  totalDurationSec: number,
  outPath: string
): string {
  // ASS alignment: 1=bottom-left, 3=bottom-right, 7=top-left, 9=top-right
  const alignMap: Record<ExportConfig['watermarkPosition'], number> = {
    'bottom-left': 1,
    'bottom-right': 3,
    'top-left': 7,
    'top-right': 9,
  };
  const alignment = alignMap[position] ?? 3;
  // ASS alpha: 00 = opaque, FF = transparent
  const alphaByte = Math.max(0, Math.min(255, Math.round((1 - Math.max(0.1, Math.min(1, opacity))) * 255)));
  const alphaHex = alphaByte.toString(16).toUpperCase().padStart(2, '0');
  const fontSize = Math.max(18, Math.round(height * 0.025));
  const safeText = text.replace(/\r?\n/g, ' ').replace(/[{}]/g, '');
  const endTs = formatAssTime(Math.max(1, totalDurationSec + 1));

  const ass = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Watermark,Arial,${fontSize},&H${alphaHex}FFFFFF,&H${alphaHex}FFFFFF,&H${alphaHex}000000,&H99000000,-1,0,0,0,100,100,0,0,1,2,1,${alignment},36,36,28,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    `Dialogue: 0,0:00:00.00,${endTs},Watermark,,0,0,0,,${safeText}`,
    '',
  ].join('\n');

  fs.writeFileSync(outPath, ass, 'utf-8');
  return outPath;
}

function wrapSubtitleLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatSrtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

function formatAssTime(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const rem = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(rem).padStart(2, '0')}`;
}

export function generateSubtitleFiles(
  scenes: Array<{ narration: string; effectiveDuration: number }>,
  config: SubtitleConfig,
  width: number,
  height: number,
  outDir: string
): { srtPath: string; assPath: string } {
  fs.mkdirSync(outDir, { recursive: true });
  const srtPath = path.join(outDir, 'subtitles.srt');
  const assPath = path.join(outDir, 'subtitles.ass');

  const srtEntries: string[] = [];
  const assEvents: string[] = [];

  let cursor = 0;
  let cueIndex = 1;

  for (const scene of scenes) {
    const dur = Math.max(1, scene.effectiveDuration);
    const text = scene.narration?.trim();
    if (text) {
      const wrapped = wrapSubtitleLines(text, Math.max(16, config.maxCharsPerLine || 28));
      // Split into 2-line chunks evenly across scene duration
      const chunks: string[] = [];
      for (let i = 0; i < wrapped.length; i += 2) {
        chunks.push(wrapped.slice(i, i + 2).join('\n'));
      }
      const chunkDur = dur / Math.max(1, chunks.length);
      chunks.forEach((chunk, ci) => {
        const start = cursor + ci * chunkDur;
        const end = Math.max(start + 0.3, cursor + (ci + 1) * chunkDur - 0.05);
        srtEntries.push(`${cueIndex}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${chunk}\n`);
        assEvents.push(
          `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,${chunk.replace(/\n/g, '\\N')}`
        );
        cueIndex++;
      });
    }
    cursor += dur;
  }

  const alignment = config.position === 'center' ? 5 : 2;
  const marginV = config.position === 'center' ? 0 : Math.round(height * 0.09);

  let styleLine = '';
  if (config.preset === 'reels-bold') {
    styleLine = `Style: Default,Arial,${config.fontSize || 48},&H0012D4FF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,4,2,${alignment},40,40,${marginV},1`;
  } else if (config.preset === 'minimal-clean') {
    styleLine = `Style: Default,Arial,${Math.max(26, (config.fontSize || 40) - 6)},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,3,2,0,${alignment},48,48,${marginV},1`;
  } else {
    // cinema-classic
    styleLine = `Style: Default,Arial,${config.fontSize || 42},&H00FFFFFF,&H00FFFFFF,&H00000000,&HAA000000,-1,0,0,0,100,100,0,0,1,3,1,${alignment},48,48,${marginV},1`;
  }

  const assContent = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    styleLine,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...assEvents,
    '',
  ].join('\n');

  fs.writeFileSync(srtPath, srtEntries.join('\n'), 'utf-8');
  fs.writeFileSync(assPath, assContent, 'utf-8');
  return { srtPath, assPath };
}

/**
 * Full End-to-End Studio Final Render Pipeline:
 * 1. Normalizes each scene (video clip, Ken Burns image, or demo gradient) + matches voiceover duration
 * 2. Concatenates scenes (Cut, Crossfade, or Fade-to-Black)
 * 3. Mixes Voiceover track + Background Music with ducking & optional loudnorm
 * 4. Burns in styled subtitles (.ass) and exports companion .srt
 * 5. Overlays Text or PNG Watermark
 * 6. Saves final H.264/AAC MP4 ready for YouTube / Reels / Shorts
 */
export async function exportFinalProjectVideo(
  project: StoryProject,
  projectDir: string,
  outputDir: string,
  onProgress?: (event: RenderProgressEvent) => void
): Promise<{ outputPath: string; srtPath?: string }> {
  const ffmpeg = resolveFfmpegPath();
  const { width, height } = getDimensions(project.aspectRatio, project.exportConfig.resolution);
  const fps = project.exportConfig.fps || 30;

  const tempDir = path.join(projectDir, 'exports', '_render_tmp');
  fs.rmSync(tempDir, { recursive: true, force: true });
  fs.mkdirSync(tempDir, { recursive: true });
  fs.mkdirSync(outputDir, { recursive: true });

  const emit = (
    stage: RenderProgressEvent['stage'],
    percent: number,
    message: string,
    extra?: Partial<RenderProgressEvent>
  ) => {
    onProgress?.({ projectId: project.id, stage, percent, message, ...extra });
  };

  if (project.scenes.length === 0) {
    throw new Error('Cannot export: project has no scenes.');
  }

  emit('preparing', 5, `Preparing ${project.scenes.length} scenes at ${width}x${height} (${fps}fps)...`);

  const preparedClips: Array<{
    clipPath: string;
    audioPath: string;
    durationSec: number;
    scene: SceneItem;
  }> = [];

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const pct = 10 + Math.round(((i + 1) / project.scenes.length) * 45);
    emit('clips', pct, `Processing Scene ${i + 1}/${project.scenes.length}: ${scene.title}...`);

    // 1) Resolve voiceover audio & exact duration
    let sceneAudioPath = scene.audioPath && fs.existsSync(scene.audioPath) ? scene.audioPath : '';
    let targetDur = Math.max(2, scene.durationSec || 5);

    if (sceneAudioPath) {
      const probed = await probeDurationSec(sceneAudioPath);
      if (probed > 0.5) {
        targetDur = Math.max(targetDur, Number((probed + 0.25).toFixed(2)));
      }
    } else {
      sceneAudioPath = path.join(tempDir, `silent_${i}.mp3`);
      await generateSilentAudio(sceneAudioPath, targetDur);
    }

    // Pad/trim audio to exact targetDur so A/V stays locked
    const normAudioPath = path.join(tempDir, `audio_${i}.wav`);
    await runBin(ffmpeg, [
      '-y',
      '-i',
      sceneAudioPath,
      '-af',
      `apad,atrim=0:${targetDur},aresample=44100`,
      '-ac',
      '2',
      '-ar',
      '44100',
      normAudioPath,
    ]);

    // 2) Resolve visual clip
    let rawVisualPath = '';
    if (scene.videoPath && fs.existsSync(scene.videoPath)) {
      rawVisualPath = scene.videoPath;
    } else if (scene.imagePath && fs.existsSync(scene.imagePath)) {
      rawVisualPath = path.join(tempDir, `kenburns_${i}.mp4`);
      await renderImageToMotionClip(
        scene.imagePath,
        rawVisualPath,
        targetDur,
        project.aspectRatio,
        fps,
        i % 2 === 0 ? 'in' : 'out'
      );
    } else {
      rawVisualPath = path.join(tempDir, `demo_${i}.mp4`);
      await generateDemoMotionClip(rawVisualPath, targetDur, project.aspectRatio, i, fps);
    }

    // Normalize video clip: exact dimensions, fps, duration, optional fade-black
    const normVideoPath = path.join(tempDir, `clip_${i}.mp4`);
    const vFilters = [
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      `fps=${fps}`,
      `tpad=stop_mode=clone:stop_duration=${targetDur}`,
      `trim=duration=${targetDur}`,
      'setpts=PTS-STARTPTS',
    ];

    if (project.exportConfig.transition === 'fade-black') {
      const fadeDur = Math.min(0.4, targetDur / 4);
      vFilters.push(`fade=t=in:st=0:d=${fadeDur}`);
      vFilters.push(`fade=t=out:st=${Math.max(0, targetDur - fadeDur)}:d=${fadeDur}`);
    }
    vFilters.push('format=yuv420p');

    await runBin(ffmpeg, [
      '-y',
      '-i',
      rawVisualPath,
      '-vf',
      vFilters.join(','),
      '-t',
      String(targetDur),
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      normVideoPath,
    ]);

    preparedClips.push({
      clipPath: normVideoPath,
      audioPath: normAudioPath,
      durationSec: targetDur,
      scene,
    });
  }

  // 3) Concatenate video track (supports crossfade or concat)
  emit('merging', 62, 'Assembling video timeline and transitions...');
  const mergedVideoPath = path.join(tempDir, 'merged_video.mp4');

  const useXfade =
    project.exportConfig.transition === 'crossfade' && preparedClips.length > 1;
  const xfadeDur = Math.min(0.6, Math.max(0.2, project.exportConfig.transitionDurationSec || 0.4));

  if (useXfade) {
    const inputs: string[] = [];
    for (const c of preparedClips) inputs.push('-i', c.clipPath);
    const filterParts: string[] = [];
    let currentLabel = '[0:v]';
    let offset = preparedClips[0].durationSec - xfadeDur;

    for (let i = 1; i < preparedClips.length; i++) {
      const outLabel = i === preparedClips.length - 1 ? '[vout]' : `[v${i}]`;
      filterParts.push(
        `${currentLabel}[${i}:v]xfade=transition=fade:duration=${xfadeDur}:offset=${Math.max(0, Number(offset.toFixed(3)))}${outLabel}`
      );
      currentLabel = outLabel;
      offset += preparedClips[i].durationSec - xfadeDur;
    }

    await runBin(ffmpeg, [
      '-y',
      ...inputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[vout]',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '19',
      '-pix_fmt',
      'yuv420p',
      mergedVideoPath,
    ]);
  } else {
    const listFile = path.join(tempDir, 'video_list.txt');
    fs.writeFileSync(
      listFile,
      preparedClips.map((c) => `file '${c.clipPath.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf-8'
    );
    await runBin(ffmpeg, [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listFile,
      '-c',
      'copy',
      mergedVideoPath,
    ]);
  }

  // 4) Concatenate voiceover audio & mix with BGM
  emit('audio', 74, 'Mixing voiceover track and background music...');
  const audioListFile = path.join(tempDir, 'audio_list.txt');
  fs.writeFileSync(
    audioListFile,
    preparedClips.map((c) => `file '${c.audioPath.replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8'
  );
  const voiceTrackPath = path.join(tempDir, 'voice_track.wav');
  await runBin(ffmpeg, [
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    audioListFile,
    '-c',
    'copy',
    voiceTrackPath,
  ]);

  const totalVideoDur = await probeDurationSec(mergedVideoPath);
  const finalAudioPath = path.join(tempDir, 'final_mix.m4a');

  const hasBgm = Boolean(project.audio.bgmPath && fs.existsSync(project.audio.bgmPath));
  if (hasBgm && project.audio.bgmPath) {
    const bgmVol = Math.max(0.02, Math.min(1, project.audio.bgmVolume ?? 0.18));
    const fadeOutStart = Math.max(0, totalVideoDur - 1.5);
    const normFilter = project.audio.normalizeAudio ? ',loudnorm=I=-16:TP=-1.5:LRA=11' : '';
    await runBin(ffmpeg, [
      '-y',
      '-i',
      voiceTrackPath,
      '-stream_loop',
      '-1',
      '-i',
      project.audio.bgmPath,
      '-filter_complex',
      `[0:a]volume=1.0[v];[1:a]atrim=0:${totalVideoDur},volume=${bgmVol},afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOutStart}:d=1.4[b];[v][b]amix=inputs=2:duration=first:dropout_transition=2${normFilter}[aout]`,
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      finalAudioPath,
    ]);
  } else {
    const afArgs = project.audio.normalizeAudio
      ? ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11']
      : [];
    await runBin(ffmpeg, [
      '-y',
      '-i',
      voiceTrackPath,
      ...afArgs,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      finalAudioPath,
    ]);
  }

  // 5) Generate subtitles (.srt & .ass)
  emit('subtitles', 84, 'Generating synchronized subtitles and styling...');
  let srtOutputPath: string | undefined;
  let assPathForBurn: string | undefined;

  if (project.subtitles.enabled) {
    const adjustedScenes = preparedClips.map((c, idx) => ({
      narration: c.scene.narration,
      effectiveDuration:
        useXfade && idx > 0 ? Math.max(0.8, c.durationSec - xfadeDur) : c.durationSec,
    }));
    const { srtPath, assPath } = generateSubtitleFiles(
      adjustedScenes,
      project.subtitles,
      width,
      height,
      tempDir
    );
    assPathForBurn = assPath;
    if (project.exportConfig.exportSrt) {
      const baseName = (project.exportConfig.outputFileName || `${project.name}.mp4`)
        .replace(/\.mp4$/i, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      srtOutputPath = path.join(outputDir, `${baseName}.srt`);
      fs.copyFileSync(srtPath, srtOutputPath);
    }
  }

  // 6) Final mux with optional Subtitles Burn-in & Watermark
  emit('merging', 90, 'Encoding final high-definition MP4...');
  const safeFileName = (project.exportConfig.outputFileName || `${project.name}.mp4`)
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalFileName = safeFileName.toLowerCase().endsWith('.mp4')
    ? safeFileName
    : `${safeFileName}.mp4`;
  const finalOutputPath = path.join(outputDir, finalFileName);

  const finalInputs = ['-i', mergedVideoPath, '-i', finalAudioPath];
  const useImgWatermark =
    project.exportConfig.watermarkEnabled &&
    project.exportConfig.watermarkType === 'image' &&
    Boolean(project.exportConfig.watermarkImagePath && fs.existsSync(project.exportConfig.watermarkImagePath));

  if (useImgWatermark && project.exportConfig.watermarkImagePath) {
    finalInputs.push('-i', project.exportConfig.watermarkImagePath);
  }

  const videoFilterSteps: string[] = [];

  if (project.subtitles.enabled && project.subtitles.burnIn && assPathForBurn) {
    videoFilterSteps.push(`ass='${escapeFfmpegFilterPath(assPathForBurn)}'`);
  }

  if (
    project.exportConfig.watermarkEnabled &&
    project.exportConfig.watermarkType === 'text' &&
    project.exportConfig.watermarkText?.trim()
  ) {
    const wmAssPath = generateWatermarkAss(
      project.exportConfig.watermarkText.trim(),
      project.exportConfig.watermarkPosition,
      project.exportConfig.watermarkOpacity ?? 0.65,
      width,
      height,
      totalVideoDur,
      path.join(tempDir, 'watermark.ass')
    );
    videoFilterSteps.push(`ass='${escapeFfmpegFilterPath(wmAssPath)}'`);
  }

  const finalArgs: string[] = ['-y', ...finalInputs];

  if (useImgWatermark) {
    const pos = project.exportConfig.watermarkPosition;
    const xExpr = pos.includes('left') ? '36' : 'W-w-36';
    const yExpr = pos.includes('top') ? '32' : 'H-h-32';
    const alpha = Math.max(0.1, Math.min(1, project.exportConfig.watermarkOpacity ?? 0.65));
    const baseChain = videoFilterSteps.length > 0 ? `[0:v]${videoFilterSteps.join(',')}[vbase]` : '[0:v]copy[vbase]';
    const logoW = Math.round(width * 0.14);
    const complex = `${baseChain};[2:v]scale=${logoW}:-1,format=rgba,colorchannelmixer=aa=${alpha}[wm];[vbase][wm]overlay=${xExpr}:${yExpr}[vfinal]`;
    finalArgs.push('-filter_complex', complex, '-map', '[vfinal]', '-map', '1:a');
  } else if (videoFilterSteps.length > 0) {
    finalArgs.push('-vf', videoFilterSteps.join(','), '-map', '0:v', '-map', '1:a');
  } else {
    finalArgs.push('-map', '0:v', '-map', '1:a');
  }

  finalArgs.push(
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-shortest',
    finalOutputPath
  );

  await runBin(ffmpeg, finalArgs, (line) => {
    if (line.includes('frame=') || line.includes('time=')) {
      emit('merging', 94, 'Encoding final MP4...', { logLine: line });
    }
  });

  emit('done', 100, `Exported successfully: ${finalFileName}`, { outputPath: finalOutputPath });
  return { outputPath: finalOutputPath, srtPath: srtOutputPath };
}
