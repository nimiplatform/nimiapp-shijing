import { AmbientBackground, Button, Surface } from '@nimiplatform/kit/ui';
import { useTranslation } from 'react-i18next';
import { ProductArea } from '../routes/product-area.js';
import type { ShijingPlatform } from '../mount-shijing.js';
import { useShijingShell } from './nimi-shell-context.tsx';

// @nimi-authority: rule.shijing.product.r016
export function RuntimeAccessBoundary({ platform }: { platform: ShijingPlatform }) {
  const { shell, session, snapshot } = useShijingShell();
  const { t } = useTranslation();

  if (platform.kind === 'web') {
    if (!snapshot.webView) return null;
    return <ProductArea key={snapshot.webView.viewKey} scope={snapshot.webView.scope} platform={platform} />;
  }

  if (snapshot.runtime.status === 'connected') {
    return (
      <ProductArea
        key={snapshot.runtime.scope.viewKey}
        scope={snapshot.runtime.scope}
        platform={platform}
      />
    );
  }

  // Managed-web desktop and upgraded <nimi-shell> hosts own the full gate overlay.
  if (platform.kind === 'desktop' || shell?.ready) {
    return null;
  }

  // Fallback for mobile when no host-injected <nimi-shell> custom element is registered.
  const appAccount = session?.account.kind === 'app-session' ? session.account : null;
  const canSignIn = snapshot.identity.status === 'signed-out' && Boolean(appAccount);
  const canConnect = snapshot.identity.status === 'signed-in' && Boolean(session);

  return (
    <AmbientBackground variant="mesh" className="shijing-protected-gate">
      <Surface
        tone="panel"
        elevation="raised"
        padding="lg"
        className="shijing-protected-gate__panel"
        data-testid="shijing-runtime-access-failure"
      >
        <h1>{t('Shell.accessTitle')}</h1>
        <p role="status">
          {snapshot.identity.status === 'checking' ? t('LocalDevelopment.checking') : t('Shell.accessDetail')}
        </p>
        {snapshot.issue && (
          <details className="shijing-protected-gate__technical">
            <summary>{t('Shell.technicalDetails')}</summary>
            <p>{snapshot.issue.message}</p>
            <code>{snapshot.issue.reasonCode}</code>
            {snapshot.issue.actionHint && <code>{snapshot.issue.actionHint}</code>}
          </details>
        )}
        <div className="shijing-protected-gate__actions">
          {canSignIn && appAccount && (
            <Button disabled={snapshot.busy !== 'none'} onClick={() => void appAccount.signIn()}>
              {t('Shell.signIn')}
            </Button>
          )}
          {canConnect && (
            <Button disabled={snapshot.busy !== 'none'} onClick={() => void session?.connectRuntime()}>
              {t('Shell.connect')}
            </Button>
          )}
          {session && (
            <Button tone="secondary" onClick={() => void session.recheck()}>
              {t('Shell.retry')}
            </Button>
          )}
        </div>
      </Surface>
    </AmbientBackground>
  );
}
