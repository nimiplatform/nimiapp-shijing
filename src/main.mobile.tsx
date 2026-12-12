import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  type NimiRemoteAppConfig,
} from '@nimiplatform/app-shell/mobile';
import { mountShijing } from './shell/mount-shijing.js';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch' | 'credentialMode'>;

// @nimi-authority: rule.shijing.product.r011
const shell = ensureNimiShellMounted();
if (!shell) throw new Error('ShiJing requires a mounted document.');
const session = createMobileNimiAppSession(__NIMI_APP_MOBILE_CONFIG__);
shell.attachSession(session, { autoStart: true });
const unmount = mountShijing({ kind: 'mobile' });
function dispose() {
  unmount();
  session.dispose();
}
if (import.meta.hot) import.meta.hot.dispose(dispose);
