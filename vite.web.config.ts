import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { nimiWebViteConfig } from '@nimiplatform/app-tools/web';
import base from './vite.config.js';
export default defineConfig(({ command, mode }) => mergeConfig(mergeConfig(base, {
  cacheDir: 'node_modules/.vite-shijing-web',
  optimizeDeps: { entries: ['src/main.web.tsx'] },
  plugins: [{ name: 'shijing-web-entry', transformIndexHtml: { order: 'pre', handler: (html: string) => html.replace('/src/main.tsx', '/src/main.web.tsx') } }],
  build: { outDir: 'dist-web' },
}), nimiWebViteConfig({ credentialMode: 'same-origin-cookie', root: import.meta.dirname, env: { ...loadEnv(mode, import.meta.dirname, ''), ...process.env }, serve: command === 'serve', release: mode === 'web-release' })));
