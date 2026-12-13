import { defineConfig, loadEnv, mergeConfig, type PluginOption } from 'vite';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';
import base from './vite.config.js';

function withoutNimiAppPlugin(plugins: readonly PluginOption[] | undefined): PluginOption[] {
  return (plugins ?? []).filter(
    (plugin) => !(plugin && typeof plugin === 'object' && 'name' in plugin && plugin.name === 'nimi-app'),
  );
}

const localWeb = process.env.NIMI_WEB_LOCAL_DEV === '1';

export default defineConfig(({ mode }) => mergeConfig({
  ...base,
  plugins: withoutNimiAppPlugin(base.plugins),
}, {
  cacheDir: 'node_modules/.vite-shijing-web',
  optimizeDeps: { entries: ['src/main.web.tsx'] },
  envDir: localWeb ? false : undefined,
  plugins: [
    nimiAppVitePlugin({
      credentialMode: 'same-origin-cookie',
      root: import.meta.dirname,
      env: localWeb ? process.env : { ...loadEnv(mode, import.meta.dirname, ''), ...process.env },
      release: mode === 'web-release',
    }),
    {
      name: 'shijing-web-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (html: string) => html.replace('/src/main.tsx', '/src/main.web.tsx'),
      },
    },
  ],
  build: { outDir: 'dist-web', emptyOutDir: true },
}));
