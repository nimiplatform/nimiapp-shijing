import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  type NimiRemoteAppConfig,
} from '@nimiplatform/app-shell/mobile';
import { mountShijing } from './shell/mount-shijing.js';
import './web.css';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch'>;

// @nimi-authority: rule.shijing.product.r011
const session = createMobileNimiAppSession(__NIMI_APP_MOBILE_CONFIG__);
const shell = ensureNimiShellMounted();
if (shell) {
  shell.setAttribute('app-id', __NIMI_APP_MOBILE_CONFIG__.appId);
  shell.setAttribute('access-mode', 'auth-required');
  shell.setAttribute('surface-tone', 'auto');
  shell.attachSession(session, { autoStart: false });
}
const dispose = mountShijing({ kind: 'mobile' }, session);
if (import.meta.hot) import.meta.hot.dispose(dispose);
