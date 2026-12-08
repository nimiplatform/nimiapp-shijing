import { getNimiShell } from '@nimiplatform/app-shell';
import { installNimiShellRuntimeBridge, openDesktopIntent } from '@nimiplatform/kit/shell/renderer/bridge';
import { mountShijing } from './shell/mount-shijing.js';

installNimiShellRuntimeBridge();
const dispose = mountShijing({
  kind: 'desktop',
  async openConfiguration() {
    const shell = getNimiShell();
    if (shell?.ready) {
      shell.openModelDrawer('main');
      return;
    }
    const result = await openDesktopIntent({
      intent: { kind: 'open-apps', appId: 'nimi.shijing', section: 'ai-models' },
    });
    if (result.status === 'rejected') {
      throw Object.assign(new Error(result.reasonCode), {
        reasonCode: result.reasonCode,
        actionHint: result.actionHint,
      });
    }
  },
});
if (import.meta.hot) import.meta.hot.dispose(dispose);
