import type {
  NimiAppScope,
  NimiAppSessionSnapshot,
} from '@nimiplatform/app-shell';

export type MountedShellView =
  | { readonly mounted: false; readonly viewKey: string; readonly scope: null }
  | { readonly mounted: true; readonly viewKey: string; readonly scope: NimiAppScope | null };

// @nimi-authority: rule.shijing.product.r016
export function resolveMountedShellView(
  platformKind: 'desktop' | 'web' | 'mobile',
  snapshot: NimiAppSessionSnapshot,
): MountedShellView {
  const { view, revoked } = snapshot;
  if (revoked || !view || (platformKind !== 'web' && !view.scope)) {
    return { mounted: false, viewKey: `${platformKind}-gate`, scope: null };
  }
  return { mounted: true, viewKey: view.viewKey, scope: view.scope };
}
