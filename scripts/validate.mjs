import { existsSync, readFileSync } from 'node:fs';

const manifest = readFileSync(new URL('../nimi.app.yaml', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

if (!/^schema_version:\s*2$/m.test(manifest)) {
  throw new Error('nimi.app.yaml schema_version: 2 marker missing');
}
if (!manifest.includes('manifest_role: submitted-input')) {
  throw new Error('submitted manifest role marker missing');
}
if (!/^carriers:$/m.test(manifest)) {
  throw new Error('nimi.app.yaml carriers declaration missing');
}
if (!/^ai_slots:$/m.test(manifest)) {
  throw new Error('nimi.app.yaml ai_slots declaration missing');
}
if (!existsSync(new URL('../NIMI_APP.md', import.meta.url))) {
  throw new Error('canonical English introduction NIMI_APP.md is missing');
}
if (existsSync(new URL('../NIMI_APP.en.md', import.meta.url))) {
  throw new Error('retired NIMI_APP.en.md must not exist');
}
if (packageJson.scripts?.dev !== 'nimi-app dev --shell electron') {
  throw new Error('official dev command marker missing');
}
if (packageJson.scripts?.['dev:shell'] !== 'nimi-app dev') {
  throw new Error('official shell selection marker missing');
}
console.log('[nimi-app] validate pre-submission self-check passed');
