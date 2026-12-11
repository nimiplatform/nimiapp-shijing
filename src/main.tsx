import { installNimiShellRuntimeBridge, openDesktopIntent } from '@nimiplatform/kit/shell/renderer/bridge';
import { mountShijing } from './shell/mount-shijing.js';

installNimiShellRuntimeBridge();
const dispose = mountShijing({
  kind: 'desktop',
  async openAccess() {
    const result = await openDesktopIntent({
      intent: { kind: 'open-apps', appId: 'nimi.shijing' },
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
