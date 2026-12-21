import esbuild from 'esbuild';
import fs from 'node:fs';

fs.mkdirSync('dist-electron', { recursive: true });

await esbuild.build({
  entryPoints: ['electron/main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: 'dist-electron/main.cjs',
  external: ['electron', 'ffmpeg-static', 'ffprobe-static', 'msedge-tts'],
  sourcemap: true,
});

await esbuild.build({
  entryPoints: ['electron/preload.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: 'dist-electron/preload.cjs',
  external: ['electron'],
  sourcemap: true,
});

console.log('[build-electron] Bundled dist-electron/main.cjs and dist-electron/preload.cjs');
