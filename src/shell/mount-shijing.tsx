import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { NimiThemeProvider, NimiToaster, TooltipProvider } from '@nimiplatform/kit/ui';
import { App } from './App.js';
import { ShijingShellProvider } from './app-shell/nimi-shell-context.tsx';
import { i18n } from './i18n/index.js';
import { installShijingGlobalErrorLogging } from './infra/renderer-log.js';
import '../styles.css';

export type ShijingPlatform = { kind: 'desktop'; openAccess(): Promise<void> } | { kind: 'web' | 'mobile' };

export function mountShijing(platform: ShijingPlatform) {
  installShijingGlobalErrorLogging();
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <I18nextProvider i18n={i18n}>
      <NimiThemeProvider defaultScheme="light">
        <TooltipProvider>
          <ShijingShellProvider>
            <App platform={platform} />
          </ShijingShellProvider>
          <NimiToaster />
        </TooltipProvider>
      </NimiThemeProvider>
    </I18nextProvider>,
  );
  return () => {
    root.unmount();
  };
}
