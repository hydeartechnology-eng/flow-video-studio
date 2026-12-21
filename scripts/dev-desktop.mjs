import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

const VITE_URL = 'http://localhost:5173';
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

function waitForServer(url, retries = 60) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (n <= 0) reject(new Error('Vite dev server did not start in time.'));
        else setTimeout(() => attempt(n - 1), 350);
      });
    };
    attempt(retries);
  });
}

// 1. Build Electron main/preload
const build = spawn(process.execPath, [path.resolve('scripts/build-electron.mjs')], {
  stdio: 'inherit',
});

build.on('close', async (code) => {
  if (code !== 0) process.exit(code ?? 1);

  // 2. Start Vite dev server
  const vite = spawn(npmCmd, ['run', 'dev'], { stdio: 'inherit', shell: isWin });

  try {
    await waitForServer(VITE_URL);
  } catch (err) {
    console.error(err);
    vite.kill();
    process.exit(1);
  }

  // 3. Launch Electron pointing at Vite
  const electron = spawn(npxCmd, ['electron', '.'], {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, VITE_DEV_SERVER_URL: VITE_URL },
  });

  electron.on('close', () => {
    vite.kill();
    process.exit(0);
  });
});
