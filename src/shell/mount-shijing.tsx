import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { NimiThemeProvider, NimiToaster, TooltipProvider } from '@nimiplatform/kit/ui';
import type { NimiAppSession } from '@nimiplatform/app-shell';
import { App } from './App.js';
import { ShijingShellProvider } from './app-shell/nimi-shell-context.tsx';
import { i18n } from './i18n/index.js';
import { installShijingGlobalErrorLogging } from './infra/renderer-log.js';
import '../styles.css';

export type ShijingPlatform = { kind: 'desktop'; openConfiguration(): Promise<void> } | { kind: 'web' | 'mobile' };

export function mountShijing(platform: ShijingPlatform, session?: NimiAppSession) {
  installShijingGlobalErrorLogging();
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <I18nextProvider i18n={i18n}>
      <NimiThemeProvider defaultScheme="light">
        <TooltipProvider>
          <ShijingShellProvider session={session}>
            <App platform={platform} />
          </ShijingShellProvider>
          <NimiToaster />
        </TooltipProvider>
      </NimiThemeProvider>
    </I18nextProvider>,
  );
  if (session) void session.start();
  return () => {
    session?.dispose();
    root.unmount();
  };
}
