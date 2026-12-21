import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { studioBackendPlugin } from './scripts/studioApiPlugin';

export default defineConfig({
  plugins: [react(), studioBackendPlugin()],
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    cors: true,
  },
});
