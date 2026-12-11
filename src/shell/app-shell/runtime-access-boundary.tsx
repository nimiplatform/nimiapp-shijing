import { ProductArea } from '../routes/product-area.js';
import type { ShijingPlatform } from '../mount-shijing.js';
import { useShijingShell } from './nimi-shell-context.tsx';

// @nimi-authority: rule.shijing.product.r016
export function RuntimeAccessBoundary({ platform }: { platform: ShijingPlatform }) {
  const { snapshot } = useShijingShell();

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

  return null;
}
