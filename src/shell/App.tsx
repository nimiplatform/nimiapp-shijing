import { useEffect } from 'react';
import { NimiAppChrome } from '@nimiplatform/kit/ui/app-chrome';
import { useTranslation } from 'react-i18next';
import appPackage from '../../package.json';
import { ShijingNavigationProvider, useShijingDestination, useShijingNavigation } from '../product/navigation/app-navigation.tsx';
import { useShijingShell } from './app-shell/nimi-shell-context.tsx';
import { RuntimeAccessBoundary } from './app-shell/runtime-access-boundary.js';
import { resolveMountedShellView } from './app-shell/shell-scope-state.ts';
import type { ShijingPlatform } from './mount-shijing.js';

export function App({ platform }: { platform: ShijingPlatform }) {
  const { snapshot, lifecycle } = useShijingShell();
  const mounted = resolveMountedShellView(platform.kind, snapshot, lifecycle);
  return (
    <ShijingNavigationProvider key={mounted.viewKey}>
      <AppFrame platform={platform} />
    </ShijingNavigationProvider>
  );
}

function AppFrame({ platform }: { platform: ShijingPlatform }) {
  const owner = useShijingNavigation();
  const destination = useShijingDestination();
  const { i18n } = useTranslation();
  const { snapshot, lifecycle } = useShijingShell();
  const ready = resolveMountedShellView(platform.kind, snapshot, lifecycle).mounted;
  const language = i18n.language.startsWith('zh') ? 'zh' : 'en';

  useEffect(() => {
    if (!ready) owner.reset();
  }, [ready, owner.reset]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  return (
    <div className="shijing-window-frame">
      {platform.kind === 'desktop' ? (
        <NimiAppChrome
          metadata={{ name: '时镜 ShiJing', version: appPackage.version, license: appPackage.license }}
          locale={language}
          navigation={owner.navigation}
          navigationEnabled={ready}
          sidebar={
            ready && destination.id === 'shijing' && owner.railAvailable
              ? { visible: owner.sidebarVisible, onVisibleChange: owner.setSidebarVisible }
              : undefined
          }
        />
      ) : null}
      <div className="shijing-window-content">
        <RuntimeAccessBoundary platform={platform} />
      </div>
    </div>
  );
}
