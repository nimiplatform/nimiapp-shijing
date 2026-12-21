import type {
  NimiAppScope,
  NimiAppSessionSnapshot,
  NimiScopeChangeReason,
} from '@nimiplatform/app-shell';

const REVOCATION_REASON_CODES = new Set([
  'RUNTIME_CLIENT_SOURCE_PAUSED',
  'RUNTIME_CLIENT_NOT_ADMITTED',
  'SOURCE_NOT_ALLOWED',
  'RUNTIME_CLIENT_CONTEXT_INVALID',
  'PRIMARY_RUNTIME_BINDING_CHANGED',
  'RUNTIME_CLIENT_SOURCE_CHANGED',
]);

export interface ShijingScopeLifecycleState {
  readonly scopeReason: NimiScopeChangeReason | null;
  readonly scopeRetained: boolean;
  readonly revokedLatch: boolean;
}

export const INITIAL_SCOPE_LIFECYCLE_STATE: ShijingScopeLifecycleState = Object.freeze({
  scopeReason: null,
  scopeRetained: false,
  revokedLatch: false,
});

function isSnapshotRevoked(snapshot: NimiAppSessionSnapshot): boolean {
  return (
    snapshot.pendingRevocation === true
    || REVOCATION_REASON_CODES.has(snapshot.issue?.reasonCode ?? '')
  );
}

function isExplicitSnapshotSignOut(snapshot: NimiAppSessionSnapshot): boolean {
  return (
    snapshot.identity?.status === 'signed-out'
    && snapshot.runtime?.status === 'disconnected'
    && snapshot.runtime.reason === 'signed-out'
    && snapshot.pendingRevocation !== true
  );
}

export function reduceScopeLifecycleFromSnapshot(
  previous: ShijingScopeLifecycleState,
  snapshot: NimiAppSessionSnapshot,
): ShijingScopeLifecycleState {
  if (isExplicitSnapshotSignOut(snapshot)) {
    return {
      scopeReason: 'signed-out',
      scopeRetained: false,
      revokedLatch: false,
    };
  }
  if (isSnapshotRevoked(snapshot)) {
    return {
      scopeReason: 'revoked',
      scopeRetained: false,
      revokedLatch: true,
    };
  }
  if (snapshot.runtime?.status === 'connected') {
    return {
      scopeReason: 'connected',
      scopeRetained: previous.scopeRetained,
      revokedLatch: false,
    };
  }
  return previous;
}

export function reduceScopeLifecycleFromScopeChange(
  previous: ShijingScopeLifecycleState,
  detail: {
    readonly scope: NimiAppScope | null;
    readonly viewKey: string | null;
    readonly retained: boolean;
    readonly reason: NimiScopeChangeReason;
  },
  snapshot: NimiAppSessionSnapshot,
): ShijingScopeLifecycleState {
  if (detail.reason === 'revoked') {
    return {
      scopeReason: 'revoked',
      scopeRetained: false,
      revokedLatch: true,
    };
  }
  if (detail.reason === 'signed-out') {
    return {
      scopeReason: 'signed-out',
      scopeRetained: false,
      revokedLatch: snapshot.pendingRevocation === true,
    };
  }
  if (isSnapshotRevoked(snapshot)) {
    return {
      scopeReason: 'revoked',
      scopeRetained: false,
      revokedLatch: true,
    };
  }
  if (detail.reason === 'connected' && detail.scope !== null) {
    return {
      scopeReason: 'connected',
      scopeRetained: detail.retained,
      revokedLatch: false,
    };
  }
  if (detail.reason === 'transient-disconnect') {
    return {
      scopeReason: 'transient-disconnect',
      scopeRetained: detail.retained,
      revokedLatch: previous.revokedLatch,
    };
  }
  return {
    scopeReason: detail.reason,
    scopeRetained: false,
    revokedLatch: previous.revokedLatch,
  };
}

export function reduceScopeLifecycleFromRevoked(): ShijingScopeLifecycleState {
  return {
    scopeReason: 'revoked',
    scopeRetained: false,
    revokedLatch: true,
  };
}

export type MountedShellView =
  | { readonly mounted: false; readonly viewKey: string; readonly scope: null }
  | { readonly mounted: true; readonly viewKey: string; readonly scope: NimiAppScope | null };

// @nimi-authority: rule.shijing.product.r016
export function resolveMountedShellView(
  platformKind: 'desktop' | 'web' | 'mobile',
  snapshot: NimiAppSessionSnapshot,
  lifecycle: ShijingScopeLifecycleState,
): MountedShellView {
  const gateKey = `${platformKind}-gate`;
  if (lifecycle.revokedLatch || isSnapshotRevoked(snapshot)) {
    return { mounted: false, viewKey: gateKey, scope: null };
  }
  if (platformKind === 'web') {
    if (!snapshot.webView) {
      return { mounted: false, viewKey: gateKey, scope: null };
    }
    if (
      snapshot.webView.scope === null
      && lifecycle.scopeReason !== null
      && lifecycle.scopeReason !== 'transient-disconnect'
      && lifecycle.scopeReason !== 'connected'
      && !lifecycle.scopeRetained
    ) {
      return { mounted: false, viewKey: gateKey, scope: null };
    }
    return {
      mounted: true,
      viewKey: snapshot.webView.viewKey,
      scope: snapshot.webView.scope,
    };
  }
  if (snapshot.runtime?.status === 'connected') {
    return {
      mounted: true,
      viewKey: snapshot.runtime.scope.viewKey,
      scope: snapshot.runtime.scope,
    };
  }
  return { mounted: false, viewKey: gateKey, scope: null };
}
