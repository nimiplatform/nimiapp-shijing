import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { handleNimiWebCoordination } from '@nimiplatform/app-tools/web/coordination';
import { onRequest } from '../functions/api/[[path]].js';

function read(relativePath) {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

test('Cloudflare Pages coordination route re-exports handleNimiWebCoordination and serves same-origin cookie context probes', async () => {
  assert.equal(onRequest, handleNimiWebCoordination);
  assert.match(read('vite.web.config.ts'), /credentialMode:\s*'same-origin-cookie'/u);

  const site = 'https://shijing.nimi.xyz';
  const response = await onRequest({
    request: new Request(`${site}/api/runtime-access/browser/v1/context`, {
      method: 'GET',
      headers: {
        origin: site,
        'sec-fetch-site': 'same-origin',
      },
    }),
    env: {
      NIMI_WEB_ORIGIN: site,
      NIMI_REALM_URL: 'https://realm.nimi.xyz',
      NIMI_WEB_APP_ID: 'nimi.shijing',
      NIMI_WEB_CLIENT_ID: 'nimi.shijing.web',
      NIMI_WEB_REDIRECT_URI: `${site}/`,
      NIMI_WEB_REALM_ENVIRONMENT_ID: 'official',
    },
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { reasonCode: 'RUNTIME_CLIENT_CONTEXT_INVALID' });
});

test('ShijingShell avoids blanket fieldset disabling and ShiJingTab releases loading state in finally', () => {
  const shell = read('src/product/shell/shijing-shell.tsx');
  const shijingTab = read('src/product/tabs/shijing-tab.tsx');

  assert.doesNotMatch(shell, /<fieldset\b[^>]*disabled=/u);
  assert.match(shell, /function handleMethodProfileChange\([^)]*\)\s*\{\s*if \(!runtime_ready\) return;/u);
  assert.match(shijingTab, /finally\s*\{\s*if \(activeSend\.current === sendToken\)\s*\{\s*activeSend\.current = null;\s*setLoading\(false\);/u);
});
