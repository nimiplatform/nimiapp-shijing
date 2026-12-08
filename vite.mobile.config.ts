import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vite';
import { parse as parseYaml } from 'yaml';
import base from './vite.config.js';
import { mobileAccess } from './capacitor.config.ts';

interface ShijingManifestV2 {
  readonly app_id?: string;
  readonly locales?: { readonly en?: { readonly display_name?: string; readonly summary?: string } };
  readonly surface_tone?: 'light' | 'dark' | 'auto';
  readonly ai_slots?: readonly {
    readonly slot_id: string;
    readonly capability_contract: string;
    readonly label?: string;
    readonly description?: string;
    readonly required?: boolean;
  }[];
}

function buildMobileShellBootstrapHtml(): string {
  const manifest = parseYaml(readFileSync(new URL('./nimi.app.yaml', import.meta.url), 'utf8')) as ShijingManifestV2;
  const bootstrap = {
    appId: manifest.app_id ?? mobileAccess.appId,
    ...(manifest.locales?.en?.display_name ? { displayName: manifest.locales.en.display_name } : {}),
    ...(manifest.locales?.en?.summary ? { description: manifest.locales.en.summary } : {}),
    accessMode: 'auth-required',
    surfaceTone: manifest.surface_tone ?? 'auto',
    officialWebBaseUrl: mobileAccess.officialWebBaseUrl,
    aiSlots: (manifest.ai_slots ?? []).map((slot) => ({
      slotId: slot.slot_id,
      capabilityContract: slot.capability_contract,
      ...(slot.label ? { label: slot.label } : {}),
      ...(slot.description ? { description: slot.description } : {}),
      ...(slot.required !== undefined ? { required: slot.required } : {}),
    })),
  };
  const safeJson = JSON.stringify(bootstrap)
    .replace(/</gu, '\\u003c')
    .replace(/>/gu, '\\u003e')
    .replace(/&/gu, '\\u0026');
  return `<script type="application/json" id="nimi-shell-bootstrap">${safeJson}</script>`;
}

const mobileShellBootstrapHtml = buildMobileShellBootstrapHtml();

export default defineConfig(mergeConfig(base, {
  plugins: [{
    name: 'shijing-mobile-entry',
    transformIndexHtml: {
      order: 'pre',
      handler: (html: string) => {
        const withEntry = html.replace('/src/main.tsx', '/src/main.mobile.tsx');
        if (/id=["']nimi-shell-bootstrap["']/iu.test(withEntry)) return withEntry;
        return withEntry.replace(/<head(?:\s[^>]*)?>/iu, (match) => `${match}\n    ${mobileShellBootstrapHtml}`);
      },
    },
  }],
  define: { __NIMI_APP_MOBILE_CONFIG__: JSON.stringify(mobileAccess) },
  build: { outDir: 'dist-mobile' },
}));
