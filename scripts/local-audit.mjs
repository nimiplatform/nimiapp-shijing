import { existsSync, readFileSync } from 'node:fs';

const manifest = readFileSync(new URL('../nimi.app.yaml', import.meta.url), 'utf8');
if (!/^schema_version:\s*2$/m.test(manifest)) {
  throw new Error('nimi.app.yaml schema_version: 2 marker missing');
}
if (!/storage_policy:\s*\r?\n\s+kind:\s*nimi-mediated-default/m.test(manifest)) {
  throw new Error('nimi.app.yaml mediated storage_policy marker missing');
}
for (const retiredPath of [
  '.nimi/scaffold.lock.json',
  '.nimi/app-scaffold/intent.json',
  '.nimi/config/app-identity.yaml',
  '.nimi/config/build-profile.yaml',
  '.nimi/config/governance.yaml',
  '.nimi/admission/submission.yaml',
  '.nimi/contracts/scaffold-boundary.yaml',
]) {
  if (existsSync(new URL(`../${retiredPath}`, import.meta.url))) {
    throw new Error(`retired Wave-0 scaffold file must be removed: ${retiredPath}`);
  }
}
console.log('[nimi-app] local-audit pre-submission self-check passed');
