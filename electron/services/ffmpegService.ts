import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import type {
  AspectRatio,
  ExportConfig,
  FlowProject,
  RenderProgressEvent,
  EditorSubtitleConfig,
  WatermarkConfig,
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

export async function hasAudioStream(filePath: string): Promise<boolean> {
  if (!fs.existsSync(filePath)) return false;
  try {
    const { stdout } = await runBin(resolveFfprobePath(), [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    return stdout.trim().includes('audio');
  } catch {
    return false;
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
    'pcm_s16le',
    outputPath,
  ]);
  return outputPath;
}

export async function generateDemoMotionClip(
  outputPath: string,
  durationSec: number,
  aspectRatio: AspectRatio,
  sceneIndex: number,
  fps = 30
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const { width, height } = getDimensions(aspectRatio, '720p');
  const palettes = ['0x141824', '0x1c1726', '0x132226', '0x241914', '0x17211a', '0x1d1c24'];
  const color = palettes[sceneIndex % palettes.length];
  await runBin(resolveFfmpegPath(), [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `color=c=${color}:s=${width}x${height}:r=${fps}:d=${durationSec}`,
    '-f',
    'lavfi',
    '-i',
    `anullsrc=r=44100:cl=stereo`,
    '-t',
    String(durationSec),
    '-vf',
    'vignette=PI/4,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-shortest',
    outputPath,
  ]);
  return outputPath;
}

function escapeFfmpegFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function wrapSubtitleLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) current = w;
    else if (current.length + 1 + w.length <= maxChars) current += ' ' + w;
    else {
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

/**
 * Generates synchronized .SRT and styled .ASS subtitles (Cinema Box with Speaker Badge, Reels Bold, or Minimal).
 */
export function generateSubtitleFiles(
  clips: Array<{ speaker: string; dialogue: string; effectiveDuration: number }>,
  config: EditorSubtitleConfig,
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

  for (const clip of clips) {
    const dur = Math.max(1, clip.effectiveDuration);
    const text = clip.dialogue?.trim();
    if (text) {
      const wrapped = wrapSubtitleLines(text, Math.max(18, config.maxCharsPerLine || 42));
      const chunks: string[] = [];
      for (let i = 0; i < wrapped.length; i += 2) {
        chunks.push(wrapped.slice(i, i + 2).join('\n'));
      }
      const chunkDur = dur / Math.max(1, chunks.length);
      chunks.forEach((chunk, ci) => {
        const start = cursor + ci * chunkDur;
        const end = Math.max(start + 0.3, cursor + (ci + 1) * chunkDur - 0.05);
        srtEntries.push(`${cueIndex}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${chunk}\n`);
        const speakerPrefix =
          config.showSpeakerBadge && clip.speaker?.trim()
            ? `{\\c&H0012D4FF&\\b1}${clip.speaker.trim()}:{\\r} `
            : '';
        assEvents.push(
          `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,${speakerPrefix}${chunk.replace(/\n/g, '\\N')}`
        );
        cueIndex++;
      });
    }
    cursor += dur;
  }

  const alignment = config.position === 'center' ? 5 : 2;
  const marginV = config.position === 'center' ? 0 : Math.round(height * 0.075);

  let styleLine = '';
  if (config.preset === 'reels-bold') {
    styleLine = `Style: Default,Arial,${config.fontSize || 46},&H0012D4FF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,4,2,${alignment},40,40,${marginV},1`;
  } else if (config.preset === 'minimal-clean') {
    styleLine = `Style: Default,Arial,${Math.max(24, (config.fontSize || 38) - 4)},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,3,2,0,${alignment},48,48,${marginV},1`;
  } else {
    // cinema-box (rounded dark box like Flow Editor)
    styleLine = `Style: Default,Arial,${config.fontSize || 38},&H00FFFFFF,&H00FFFFFF,&H55000000,&HAA0B0D12,-1,0,0,0,100,100,0,0,3,10,0,${alignment},52,52,${marginV},1`;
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
 * Generates a Static or Moving/Floating Text Watermark ASS overlay (100% compatible with ffmpeg-static libass).
 */
export function generateWatermarkAss(
  wm: WatermarkConfig,
  width: number,
  height: number,
  totalDurationSec: number,
  outPath: string
): string {
  const alphaByte = Math.max(
    0,
    Math.min(255, Math.round((1 - Math.max(0.1, Math.min(1, wm.opacity ?? 0.65))) * 255))
  );
  const alphaHex = alphaByte.toString(16).toUpperCase().padStart(2, '0');
  const fontSize = Math.max(20, Math.round(height * 0.028));
  const safeText = (wm.text || 'Flow Video Studio').replace(/\r?\n/g, ' ').replace(/[{}]/g, '');

  const events: string[] = [];
  const dur = Math.max(2, totalDurationSec + 1);
  const speed = Math.max(1, Math.min(10, wm.speed || 3));

  if (wm.motion === 'static') {
    const alignMap: Record<WatermarkConfig['position'], number> = {
      'bottom-left': 1,
      'bottom-right': 3,
      'top-left': 7,
      'top-right': 9,
    };
    const alignment = alignMap[wm.position] ?? 3;
    events.push(
      `Dialogue: 0,0:00:00.00,${formatAssTime(dur)},Watermark,,0,0,0,,{\\an${alignment}}${safeText}`
    );
  } else {
    // Moving Watermark Studio: bounce, horizontal-scroll, or corner-cycle via ASS \move
    const segDur = Math.max(2.5, 11 - speed * 0.8);
    const padX = Math.round(width * 0.14);
    const padY = Math.round(height * 0.12);
    const waypoints: Array<[number, number]> =
      wm.motion === 'horizontal-scroll'
        ? [
            [padX, Math.round(height * 0.12)],
            [width - padX, Math.round(height * 0.12)],
            [padX, Math.round(height * 0.12)],
          ]
        : wm.motion === 'corner-cycle'
          ? [
              [padX, padY],
              [width - padX, padY],
              [width - padX, height - Math.round(height * 0.22)],
              [padX, height - Math.round(height * 0.22)],
            ]
          : [
              // bounce diagonal floating path
              [padX, padY],
              [width - padX, Math.round(height * 0.45)],
              [Math.round(width * 0.3), height - Math.round(height * 0.24)],
              [width - padX, padY],
            ];

    let t = 0;
    let step = 0;
    while (t < dur) {
      const nextT = Math.min(dur, t + segDur);
      const [x1, y1] = waypoints[step % waypoints.length];
      const [x2, y2] = waypoints[(step + 1) % waypoints.length];
      events.push(
        `Dialogue: 0,${formatAssTime(t)},${formatAssTime(nextT)},Watermark,,0,0,0,,{\\an5\\move(${x1},${y1},${x2},${y2})}${safeText}`
      );
      t = nextT;
      step++;
    }
  }

  const ass = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Watermark,Arial,${fontSize},&H${alphaHex}FFFFFF,&H${alphaHex}FFFFFF,&H${alphaHex}000000,&H99000000,-1,0,0,0,100,100,0,0,1,2,1,5,36,36,28,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events,
    '',
  ].join('\n');

  fs.writeFileSync(outPath, ass, 'utf-8');
  return outPath;
}

/**
 * Full NLE Flow Editor Merger & Export Engine:
 * - Preserves each downloaded Google Flow clip's native synchronized dialogue & SFX audio
 * - Supports Cut, Crossfade, and Fade-to-Black transitions
 * - Mixes Background Music (BGM) with Auto-Ducking & Broadcast Loudness Normalization
 * - Burns in Master Subtitles (Cinema Box with Speaker Badge / Reels Bold / Minimal) + exports .SRT
 * - Overlays Static or Moving/Floating Watermark (Text or PNG Logo)
 */
export async function exportFlowProjectVideo(
  project: FlowProject,
  projectDir: string,
  outputDir: string,
  onProgress?: (event: RenderProgressEvent) => void
): Promise<{ outputPath: string; srtPath?: string }> {
  const ffmpeg = resolveFfmpegPath();
  const { width, height } = getDimensions(
    project.exportConfig.aspectRatio || project.aspectRatio,
    project.exportConfig.resolution
  );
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

  if (project.shots.length === 0) {
    throw new Error('No shots in project to merge/export.');
  }

  emit('preparing', 6, `Preparing ${project.shots.length} Flow clips at ${width}x${height} (${fps}fps)...`);

  const prepared: Array<{
    videoPath: string;
    audioPath: string;
    durationSec: number;
    speaker: string;
    dialogue: string;
  }> = [];

  for (let i = 0; i < project.shots.length; i++) {
    const shot = project.shots[i];
    const pct = 10 + Math.round(((i + 1) / project.shots.length) * 45);
    emit('clips', pct, `Normalizing Shot ${i + 1}/${project.shots.length}: ${shot.id}...`);

    let srcClip = shot.videoPath && fs.existsSync(shot.videoPath) ? shot.videoPath : '';
    let dur = Math.max(2, shot.actualDurationSec || shot.durationSec || 10);

    if (!srcClip) {
      srcClip = path.join(tempDir, `demo_${i}.mp4`);
      await generateDemoMotionClip(srcClip, dur, project.exportConfig.aspectRatio, i, fps);
    } else {
      const probed = await probeDurationSec(srcClip);
      if (probed > 0.4) dur = Number(probed.toFixed(2));
    }

    const normVideo = path.join(tempDir, `v_${i}.mp4`);
    const vFilters = [
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      `fps=${fps}`,
      'setpts=PTS-STARTPTS',
    ];
    if (project.exportConfig.transition === 'fade-black') {
      const fd = Math.min(0.4, dur / 4);
      vFilters.push(`fade=t=in:st=0:d=${fd}`);
      vFilters.push(`fade=t=out:st=${Math.max(0, dur - fd)}:d=${fd}`);
    }
    vFilters.push('format=yuv420p');

    await runBin(ffmpeg, [
      '-y',
      '-i',
      srcClip,
      '-vf',
      vFilters.join(','),
      '-t',
      String(dur),
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '19',
      '-pix_fmt',
      'yuv420p',
      normVideo,
    ]);

    const normAudio = path.join(tempDir, `a_${i}.wav`);
    const clipHasAudio = project.audio.keepClipAudio && (await hasAudioStream(srcClip));
    if (clipHasAudio) {
      await runBin(ffmpeg, [
        '-y',
        '-i',
        srcClip,
        '-vn',
        '-af',
        `apad,atrim=0:${dur},aresample=44100`,
        '-ac',
        '2',
        '-ar',
        '44100',
        normAudio,
      ]);
    } else {
      await generateSilentAudio(normAudio, dur);
    }

    prepared.push({
      videoPath: normVideo,
      audioPath: normAudio,
      durationSec: dur,
      speaker: shot.speaker,
      dialogue: shot.dialogue,
    });
  }

  // Merge video track
  emit('merging', 62, 'Stitching multi-track video timeline...');
  const mergedVideo = path.join(tempDir, 'merged_video.mp4');
  const useXfade = project.exportConfig.transition === 'crossfade' && prepared.length > 1;
  const xfadeDur = Math.min(0.6, Math.max(0.2, project.exportConfig.transitionDurationSec || 0.35));

  if (useXfade) {
    const inputs: string[] = [];
    for (const c of prepared) inputs.push('-i', c.videoPath);
    const filterParts: string[] = [];
    let current = '[0:v]';
    let offset = prepared[0].durationSec - xfadeDur;

    for (let i = 1; i < prepared.length; i++) {
      const out = i === prepared.length - 1 ? '[vout]' : `[v${i}]`;
      filterParts.push(
        `${current}[${i}:v]xfade=transition=fade:duration=${xfadeDur}:offset=${Math.max(0, Number(offset.toFixed(3)))}${out}`
      );
      current = out;
      offset += prepared[i].durationSec - xfadeDur;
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
      'veryfast',
      '-crf',
      '19',
      '-pix_fmt',
      'yuv420p',
      mergedVideo,
    ]);
  } else {
    const listFile = path.join(tempDir, 'vlist.txt');
    fs.writeFileSync(
      listFile,
      prepared.map((c) => `file '${c.videoPath.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf-8'
    );
    await runBin(ffmpeg, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', mergedVideo]);
  }

  // Merge dialogue audio + BGM auto-ducking
  emit('audio', 74, 'Mixing dialogue audio & BGM score...');
  const aListFile = path.join(tempDir, 'alist.txt');
  fs.writeFileSync(
    aListFile,
    prepared.map((c) => `file '${c.audioPath.replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8'
  );
  const dialogueTrack = path.join(tempDir, 'dialogue.wav');
  await runBin(ffmpeg, ['-y', '-f', 'concat', '-safe', '0', '-i', aListFile, '-c', 'copy', dialogueTrack]);

  const totalDur = await probeDurationSec(mergedVideo);
  const finalAudio = path.join(tempDir, 'final_mix.m4a');
  const hasBgm = Boolean(project.audio.bgmPath && fs.existsSync(project.audio.bgmPath));

  if (hasBgm && project.audio.bgmPath) {
    const bgmVol = Math.max(0.03, Math.min(1, project.audio.bgmVolume ?? 0.25));
    const fadeStart = Math.max(0, totalDur - 1.5);
    const norm = project.audio.normalizeAudio ? ',loudnorm=I=-16:TP=-1.5:LRA=11' : '';
    const mixGraph = project.audio.autoDucking
      ? `[0:a]asplit=2[dlg][sc];[1:a]atrim=0:${totalDur},volume=${bgmVol},afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeStart}:d=1.4[bgm];[bgm][sc]sidechaincompress=threshold=0.04:ratio=4:attack=30:release=300[ducked];[dlg][ducked]amix=inputs=2:duration=first:dropout_transition=2${norm}[aout]`
      : `[0:a]volume=1.0[dlg];[1:a]atrim=0:${totalDur},volume=${bgmVol},afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeStart}:d=1.4[bgm];[dlg][bgm]amix=inputs=2:duration=first:dropout_transition=2${norm}[aout]`;

    await runBin(ffmpeg, [
      '-y',
      '-i',
      dialogueTrack,
      '-stream_loop',
      '-1',
      '-i',
      project.audio.bgmPath,
      '-filter_complex',
      mixGraph,
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      finalAudio,
    ]);
  } else {
    const afArgs = project.audio.normalizeAudio ? ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11'] : [];
    await runBin(ffmpeg, ['-y', '-i', dialogueTrack, ...afArgs, '-c:a', 'aac', '-b:a', '192k', finalAudio]);
  }

  // Subtitles & Moving/Static Watermark
  emit('subtitles', 84, 'Building Master Subtitles & Watermark layer...');
  let srtOutputPath: string | undefined;
  const videoFilterSteps: string[] = [];

  if (project.subtitles.enabled) {
    const adjusted = prepared.map((c, idx) => ({
      speaker: c.speaker,
      dialogue: c.dialogue,
      effectiveDuration: useXfade && idx > 0 ? Math.max(0.8, c.durationSec - xfadeDur) : c.durationSec,
    }));
    const { srtPath, assPath } = generateSubtitleFiles(adjusted, project.subtitles, width, height, tempDir);
    if (project.subtitles.burnIn) {
      videoFilterSteps.push(`ass='${escapeFfmpegFilterPath(assPath)}'`);
    }
    if (project.exportConfig.exportSrt) {
      const base = (project.exportConfig.outputFileName || `${project.name}.mp4`)
        .replace(/\.mp4$/i, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      srtOutputPath = path.join(outputDir, `${base}.srt`);
      fs.copyFileSync(srtPath, srtOutputPath);
    }
  }

  const useImgWm =
    project.watermark.enabled &&
    project.watermark.type === 'image' &&
    Boolean(project.watermark.imagePath && fs.existsSync(project.watermark.imagePath));

  if (project.watermark.enabled && project.watermark.type === 'text' && project.watermark.text?.trim()) {
    const wmAss = generateWatermarkAss(
      project.watermark,
      width,
      height,
      totalDur,
      path.join(tempDir, 'watermark.ass')
    );
    videoFilterSteps.push(`ass='${escapeFfmpegFilterPath(wmAss)}'`);
  }

  emit('merging', 90, 'Encoding final master MP4...');
  const safeFile = (project.exportConfig.outputFileName || `${project.name}_final.mp4`).replace(
    /[^a-zA-Z0-9._-]/g,
    '_'
  );
  const finalName = safeFile.toLowerCase().endsWith('.mp4') ? safeFile : `${safeFile}.mp4`;
  const finalOutputPath = path.join(outputDir, finalName);

  const finalInputs = ['-i', mergedVideo, '-i', finalAudio];
  if (useImgWm && project.watermark.imagePath) {
    finalInputs.push('-i', project.watermark.imagePath);
  }

  const finalArgs: string[] = ['-y', ...finalInputs];
  if (useImgWm) {
    const alpha = Math.max(0.1, Math.min(1, project.watermark.opacity ?? 0.65));
    const speedPx = Math.max(15, (project.watermark.speed || 3) * 18);
    const pos = project.watermark.position;
    let xExpr = pos.includes('left') ? '36' : 'W-w-36';
    let yExpr = pos.includes('top') ? '32' : 'H-h-32';
    if (project.watermark.motion === 'horizontal-scroll') {
      xExpr = `mod(t*${speedPx},W+w)-w`;
      yExpr = '36';
    } else if (project.watermark.motion === 'bounce') {
      xExpr = `abs(mod(t*${speedPx},2*(W-w))-(W-w))`;
      yExpr = `abs(mod(t*${Math.round(speedPx * 0.65)},2*(H-h))-(H-h))`;
    }
    const baseChain = videoFilterSteps.length > 0 ? `[0:v]${videoFilterSteps.join(',')}[vbase]` : '[0:v]copy[vbase]';
    const logoW = Math.round(width * 0.14);
    const complex = `${baseChain};[2:v]scale=${logoW}:-1,format=rgba,colorchannelmixer=aa=${alpha}[wm];[vbase][wm]overlay=x='${xExpr}':y='${yExpr}'[vfinal]`;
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
    'fast',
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
      emit('merging', 95, 'Encoding final master MP4...', { logLine: line });
    }
  });

  emit('done', 100, `Exported master video: ${finalName}`, { outputPath: finalOutputPath });
  return { outputPath: finalOutputPath, srtPath: srtOutputPath };
}
