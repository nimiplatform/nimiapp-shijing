import { ProductArea } from '../routes/product-area.js';
import type { ShijingPlatform } from '../mount-shijing.js';
import { useShijingShell } from './nimi-shell-context.tsx';
import { resolveMountedShellView } from './shell-scope-state.ts';

// @nimi-authority: rule.shijing.product.r016
export function RuntimeAccessBoundary({ platform }: { platform: ShijingPlatform }) {
  const { snapshot, lifecycle } = useShijingShell();
  const mounted = resolveMountedShellView(platform.kind, snapshot, lifecycle);

  if (!mounted.mounted) {
    return null;
  }

  return (
    <ProductArea
      key={mounted.viewKey}
      scope={mounted.scope}
      platform={platform}
    />
  );
}
