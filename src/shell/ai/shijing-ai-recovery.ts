import type { NimiShellElement } from '@nimiplatform/app-shell';
import type { RuntimeAiFailureRecoveryKind } from '../../domain/reading.ts';
import type { ShijingPlatform } from '../mount-shijing.js';

// @nimi-authority: rule.shijing.ia.r005
export async function openShijingRuntimeAiRecovery(
  kind: Exclude<RuntimeAiFailureRecoveryKind, 'retry'>,
  shell: NimiShellElement,
  platform: ShijingPlatform,
): Promise<void> {
  if (kind !== 'runtime_access') {
    shell.openCenter({ section: 'models', slotId: 'main' });
    return;
  }
  if (platform.kind === 'desktop') return platform.openAccess();
  if (!shell.session) throw new Error('RUNTIME_SESSION_UNAVAILABLE');
  await shell.session.recheck();
}
