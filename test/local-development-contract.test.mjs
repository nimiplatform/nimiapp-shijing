import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function read(relativePath) {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

test('manifest declares v2 App Access, carriers, and ai_slots on the shared managed desktop carrier', () => {
  const manifest = read('nimi.app.yaml');
  const packageJson = JSON.parse(read('package.json'));

  assert.match(manifest, /^schema_version: 2$/m);
  assert.match(manifest, /^app_id: nimi\.shijing$/m);
  assert.match(manifest, /^profile: standalone$/m);
  assert.match(manifest, /^manifest_role: submitted-input$/m);
  assert.match(manifest, /^carriers:$/m);
  assert.match(manifest, /^\s{2}- managed-web$/m);
  assert.match(manifest, /^\s{2}- web$/m);
  assert.match(manifest, /^\s{2}- mobile$/m);
  assert.match(manifest, /^locales:$/m);
  assert.match(manifest, /^\s{2}en:$/m);
  assert.match(manifest, /^\s{2}zh-CN:$/m);
  assert.match(manifest, /^surface_tone: auto$/m);
  assert.match(manifest, /^desktop:$/m);
  assert.match(manifest, /^\s{2}window:$/m);
  assert.match(manifest, /^\s{4}width: 1320$/m);
  assert.match(manifest, /^\s{4}height: 900$/m);
  assert.match(manifest, /^\s{4}min_width: 390$/m);
  assert.match(manifest, /^\s{4}min_height: 620$/m);
  assert.match(manifest, /^\s{4}title_bar_style: hidden$/m);
  assert.match(manifest, /^app_access:$/m);
  assert.match(manifest, /^\s{2}- runtime\.consume$/m);
  assert.match(manifest, /^\s{2}- app\.activity$/m);
  assert.doesNotMatch(manifest, /agent\.local|agent\.configure/);
  assert.match(manifest, /^ai_slots:$/m);
  assert.match(manifest, /^\s{2}- slot_id: main$/m);
  assert.match(manifest, /^\s{4}capability_contract: text\.generate$/m);
  assert.match(manifest, /^storage_policy:$/m);
  assert.match(manifest, /^\s{2}kind: nimi-mediated-default$/m);
  assert.match(manifest, /^local_development:$/m);
  assert.match(manifest, /^\s{2}electron:$/m);
  assert.match(manifest, /^\s{4}renderer_origin: http:\/\/127\.0\.0\.1:1430$/m);
  assert.doesNotMatch(
    manifest,
    /^(?:version|display_name|capability_contract_refs|required_standardized_feature_refs):|permissions:|execution_profile_ref|workspace-app|agents\.interact/m,
  );
  for (const retiredPath of [
    '.nimi/scaffold.lock.json',
    '.nimi/app-scaffold/intent.json',
    '.nimi/config/app-identity.yaml',
    '.nimi/config/build-profile.yaml',
    '.nimi/config/governance.yaml',
    '.nimi/admission/submission.yaml',
    '.nimi/contracts/scaffold-boundary.yaml',
    'NIMI_APP.en.md',
    'src-electron',
  ]) {
    assert.equal(existsSync(new URL(`../${retiredPath}`, import.meta.url)), false, `${retiredPath} should not exist`);
  }
  assert.equal(existsSync(new URL('../NIMI_APP.md', import.meta.url)), true);
  assert.equal(existsSync(new URL('../NIMI_APP.zh-CN.md', import.meta.url)), true);
  assert.equal(packageJson.scripts.dev, 'nimi-app dev --shell electron');
  assert.equal(packageJson.scripts['dev:renderer'], 'vite --host 127.0.0.1 --port 1430 --strictPort');
  assert.equal(packageJson.scripts['dev:electron'], undefined);
  assert.equal(packageJson.scripts['dev:tauri'], undefined);
  assert.equal(packageJson.scripts['acceptance:electron'], undefined);
  assert.equal(packageJson.scripts['acceptance:tauri'], undefined);
  assert.equal(packageJson.scripts['dev:shell'], 'nimi-app dev');
  assert.equal(packageJson.scripts.sync, 'nimi-app sync');
  assert.equal(packageJson.scripts['check:platform'], 'nimi-app check');
  assert.match(packageJson.scripts.check, /^pnpm run check:platform && /);
  assert.equal(packageJson.scripts.pack, 'nimi-app pack');
  assert.equal(packageJson.scripts.doctor, undefined);
  assert.equal(packageJson.scripts['prepare:workspace-surfaces'], undefined);
  assert.equal(packageJson.scripts['build:electron'], undefined);
  assert.equal(packageJson.devDependencies.electron, undefined);
  assert.equal(packageJson.devDependencies['@electron/packager'], undefined);
});

test('renderer consumes the App self text-generate scenario path via host-injected app-shell without portable authority', () => {
  const indexHtml = read('index.html');
  const mainEntry = read('src/main.tsx');
  const webEntry = read('src/main.web.tsx');
  const mobileEntry = read('src/main.mobile.tsx');
  const runtime = read('src/shell/local-development/shijing-local-app-runtime.ts');
  const status = read('src/shell/local-development/shijing-local-development-status.tsx');
  const productArea = read('src/shell/routes/product-area.tsx');
  const runtimeAI = read('src/shell/ai/shijing-runtime-ai.ts');

  assert.match(indexHtml, /<nimi-shell><\/nimi-shell>/);
  assert.match(mainEntry, /mountShijing/);
  assert.match(mainEntry, /openDesktopIntent/);
  assert.doesNotMatch(mainEntry, /@nimiplatform\/app-shell\/runtime|@nimiplatform\/kit\/auth\/app/);
  assert.match(webEntry, /mountShijing/);
  assert.doesNotMatch(webEntry, /@nimiplatform\/app-shell\/runtime|@nimiplatform\/kit\/auth\/app/);
  assert.match(mobileEntry, /createMobileNimiAppSession/);
  assert.match(mobileEntry, /ensureNimiShellMounted/);
  assert.match(mobileEntry, /@nimiplatform\/app-shell\/mobile/);
  assert.doesNotMatch(mobileEntry, /@nimiplatform\/app-shell\/runtime/);
  assert.match(runtime, /extractNimiErrorFields/);
  assert.doesNotMatch(runtime, /SHIJING_AGENTS_INTERACT_PERMISSION|agents\.interact|permissions\./);
  assert.doesNotMatch(status, /auth\.status/);
  assert.match(status, /aiConfig\.get/);
  assert.match(status, /<nimi-model-pill\s+slot-id="main"/);
  assert.doesNotMatch(status, /agents\.listReferences|selectedAgentHandle/);
  assert.doesNotMatch(status, /permissions\.|agents\.interact/);
  assert.match(
    productArea,
    /new ShijingRuntimeStoragePersistenceClient\(/,
  );
  assert.match(productArea, /persistenceClient=\{shijingPersistenceClient\}/);
  assert.doesNotMatch(productArea, /IndexedDBPersistenceAdapter|InMemoryPersistenceAdapter/);
  // The installed renderer shares this route and must not project account identity.
  assert.doesNotMatch(productArea, /currentUser|ShijingShellAccount|<ShijingShell\s+account=/);
  assert.match(productArea, /createShijingRuntimeAiClient/);
  assert.match(productArea, /createShijingConversationChatBridge/);
  assert.match(runtimeAI, /client\.ai\.scenario\.execute/);
  assert.match(runtimeAI, /type:\s*'text-generate'/);
  assert.match(runtimeAI, /selection:\s*\{\s*slotId:\s*SHIJING_MAIN_AI_SLOT_ID\s*\}/);
  assert.doesNotMatch(
    runtimeAI,
    /generateCandidate|agents\.listReferences|conversation\.(?:open|send|subscribe)|NimiLocalAppAgentHandle|localAgentId|subjectUserId|runNimiTextGenerate/,
  );
  assert.doesNotMatch(
    `${runtime}\n${status}\n${runtimeAI}`,
    /runtimeEndpoint|NIMI_RUNTIME_GRPC_ADDR|bearerToken|accessToken|sessionProof\s*[:=]|grantId\s*[:=]/,
  );
});

test('local development status renders inside the settings page, not above the product shell', () => {
  const productArea = read('src/shell/routes/product-area.tsx');
  const shell = read('src/product/shell/shijing-shell.tsx');
  const settingsPage = read('src/product/settings/settings-page-view.tsx');
  const styles = read('src/styles.css');

  // The status panel is injected into the 设置 sub-page as an extra module.
  assert.match(productArea, /targetId: 'settings-local-development'/);
  assert.match(productArea, /<ShijingShell settingsExtras=\{settingsExtras\}[^>]*\/>/);
  // Saved RiJing Readings are published through the SDK App activity client.
  assert.match(productArea, /activity=\{activity\}/);
  assert.doesNotMatch(productArea, /^\s*<ShijingLocalDevelopmentStatus \/>$/m);
  assert.match(shell, /settingsExtras=\{props\.settingsExtras \?\? null\}/);
  assert.match(settingsPage, /extras\.targetId/);
  assert.match(settingsPage, /extras\.content/);

  // The shell grid is single-row again: no status band above the product.
  assert.match(
    styles,
    /\.shijing-local-development-shell\s*\{[^}]*grid-template-rows:\s*minmax\(0, 1fr\)/s,
  );
  assert.match(
    styles,
    /\.shijing-local-development-shell\s*>\s*\.shijing-app\s*\{[^}]*height:\s*100%/s,
  );
  assert.doesNotMatch(
    styles,
    /\.shijing-local-development-shell\s*\{[^}]*grid-template-rows:\s*auto/s,
  );
  // The panel flows with the settings scroll container instead of capping its
  // own height, and it is never fixed-positioned over product controls.
  assert.doesNotMatch(
    styles,
    /\.shijing-local-development\s*\{[^}]*position:\s*fixed/s,
  );
  assert.doesNotMatch(
    styles,
    /\.shijing-local-development\s*\{[^}]*max-height/s,
  );
});

test('app-managed Runtime model and self-auth paths are removed', () => {
  const productArea = read('src/shell/routes/product-area.tsx');
  const settings = read('src/product/settings/response-preferences-editor.tsx');

  assert.doesNotMatch(productArea, /subjectUserId|runtimeEndpoint|AgentHandle/);
  assert.doesNotMatch(settings, /ShijingAiModelConfigSection|settings-ai-model-config/);
});
