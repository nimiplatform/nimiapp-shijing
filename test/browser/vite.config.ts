import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import appConfig from '../../vite.config.ts';

// These fixtures mount components with a test session. The supervised App entry owns the Home shell.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: appConfig.resolve,
  server: appConfig.server,
  optimizeDeps: { entries: ['test/browser/*.html'] },
});
