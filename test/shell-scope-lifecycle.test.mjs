import assert from 'node:assert/strict';
import test from 'node:test';

import {
  INITIAL_SCOPE_LIFECYCLE_STATE,
  reduceScopeLifecycleFromRevoked,
  reduceScopeLifecycleFromScopeChange,
  reduceScopeLifecycleFromSnapshot,
  resolveMountedShellView,
} from '../src/shell/app-shell/shell-scope-state.ts';

function fakeScope(viewKey) {
  return {
    client: {},
    features: {},
    signal: new AbortController().signal,
    viewKey,
  };
}

function baseSnapshot(overrides = {}) {
  return {
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected' },
    busy: 'none',
    issue: null,
    pendingRevocation: false,
    webView: null,
    ...overrides,
  };
}

test('cold web visit stays gated until admitted', () => {
  const snapshot = baseSnapshot();
  const lifecycle = reduceScopeLifecycleFromSnapshot(INITIAL_SCOPE_LIFECYCLE_STATE, snapshot);
  const view = resolveMountedShellView('web', snapshot, lifecycle);

  assert.deepEqual(view, { mounted: false, viewKey: 'web-gate', scope: null });
  assert.equal(lifecycle.revokedLatch, false);
});

test('transient web disconnect retains mounted viewKey while fencing scope', () => {
  const scope1 = fakeScope('web-1-1');
  const connectedSnapshot = baseSnapshot({
    identity: { status: 'signed-in', user: { displayName: 'A', accountId: 'acc-1' }, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'connected', scope: scope1 },
    webView: { viewKey: 'web-1-1', scope: scope1 },
  });
  let lifecycle = reduceScopeLifecycleFromScopeChange(
    INITIAL_SCOPE_LIFECYCLE_STATE,
    { scope: scope1, viewKey: 'web-1-1', retained: false, reason: 'connected' },
    connectedSnapshot,
  );
  assert.deepEqual(resolveMountedShellView('web', connectedSnapshot, lifecycle), {
    mounted: true,
    viewKey: 'web-1-1',
    scope: scope1,
  });

  const recoveringSnapshot = baseSnapshot({
    identity: connectedSnapshot.identity,
    runtime: { status: 'recovering' },
    webView: { viewKey: 'web-1-1', scope: null },
  });
  lifecycle = reduceScopeLifecycleFromScopeChange(
    lifecycle,
    { scope: null, viewKey: 'web-1-1', retained: true, reason: 'transient-disconnect' },
    recoveringSnapshot,
  );
  assert.equal(lifecycle.scopeReason, 'transient-disconnect');
  assert.equal(lifecycle.scopeRetained, true);
  assert.equal(lifecycle.revokedLatch, false);
  assert.deepEqual(resolveMountedShellView('web', recoveringSnapshot, lifecycle), {
    mounted: true,
    viewKey: 'web-1-1',
    scope: null,
  });

  const scope2 = fakeScope('web-1-2');
  const reconnectedSnapshot = baseSnapshot({
    identity: connectedSnapshot.identity,
    runtime: { status: 'connected', scope: scope2 },
    webView: { viewKey: 'web-1-1', scope: scope2 },
  });
  lifecycle = reduceScopeLifecycleFromScopeChange(
    lifecycle,
    { scope: scope2, viewKey: 'web-1-1', retained: true, reason: 'connected' },
    reconnectedSnapshot,
  );
  assert.deepEqual(resolveMountedShellView('web', reconnectedSnapshot, lifecycle), {
    mounted: true,
    viewKey: 'web-1-1',
    scope: scope2,
  });
});

test('revocation latches closed and explicit signed-out clears revokedLatch while keeping private view unmounted', () => {
  const scope1 = fakeScope('web-1-1');
  const staleWebSnapshot = baseSnapshot({
    identity: { status: 'signed-in', user: { displayName: 'A', accountId: 'acc-1' }, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'disconnected' },
    webView: { viewKey: 'web-1-1', scope: null },
  });

  // Revocation event immediately fences private product even if webView is still transiently present.
  let lifecycle = reduceScopeLifecycleFromRevoked();
  assert.equal(lifecycle.revokedLatch, true);
  assert.deepEqual(resolveMountedShellView('web', staleWebSnapshot, lifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });

  // Pending revocation keeps the latch engaged.
  const pendingSignOutSnapshot = baseSnapshot({
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected', reason: 'signed-out' },
    pendingRevocation: true,
    webView: null,
  });
  lifecycle = reduceScopeLifecycleFromScopeChange(
    lifecycle,
    { scope: null, viewKey: null, retained: false, reason: 'signed-out' },
    pendingSignOutSnapshot,
  );
  assert.equal(lifecycle.revokedLatch, true);
  assert.deepEqual(resolveMountedShellView('web', pendingSignOutSnapshot, lifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });

  // Explicit completed signed-out clears revokedLatch and keeps private product unmounted.
  const signedOutSnapshot = baseSnapshot({
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected', reason: 'signed-out' },
    pendingRevocation: false,
    webView: null,
  });
  lifecycle = reduceScopeLifecycleFromScopeChange(
    lifecycle,
    { scope: null, viewKey: null, retained: false, reason: 'signed-out' },
    signedOutSnapshot,
  );
  assert.equal(lifecycle.scopeReason, 'signed-out');
  assert.equal(lifecycle.revokedLatch, false);
  assert.deepEqual(resolveMountedShellView('web', signedOutSnapshot, lifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });

  // Snapshot-only path after revocation also clears revokedLatch on explicit signed-out.
  const fromSnapshot = reduceScopeLifecycleFromSnapshot(reduceScopeLifecycleFromRevoked(), signedOutSnapshot);
  assert.equal(fromSnapshot.revokedLatch, false);
  assert.equal(fromSnapshot.scopeReason, 'signed-out');
});

test('manual disconnect and revocation reason codes unmount private product state', () => {
  const manualSnapshot = baseSnapshot({
    identity: { status: 'signed-in', user: { displayName: 'A', accountId: 'acc-1' }, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'disconnected', reason: 'manual-disconnect' },
    webView: { viewKey: 'web-1-1', scope: null },
  });
  const manualLifecycle = reduceScopeLifecycleFromScopeChange(
    INITIAL_SCOPE_LIFECYCLE_STATE,
    { scope: null, viewKey: null, retained: false, reason: 'manual-disconnect' },
    manualSnapshot,
  );
  assert.deepEqual(resolveMountedShellView('web', manualSnapshot, manualLifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });

  const pausedSnapshot = baseSnapshot({
    identity: manualSnapshot.identity,
    runtime: { status: 'unavailable' },
    issue: { area: 'runtime', message: 'Source paused', reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED' },
    webView: { viewKey: 'web-1-1', scope: null },
  });
  const pausedLifecycle = reduceScopeLifecycleFromSnapshot(INITIAL_SCOPE_LIFECYCLE_STATE, pausedSnapshot);
  assert.equal(pausedLifecycle.revokedLatch, true);
  assert.deepEqual(resolveMountedShellView('web', pausedSnapshot, pausedLifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });
});

test('cross-account viewKey switch produces distinct view keys on web, desktop, and mobile', () => {
  const scopeA = fakeScope('connection-1');
  const scopeB = fakeScope('connection-2');
  const snapA = baseSnapshot({
    identity: { status: 'signed-in', user: { displayName: 'A', accountId: 'acc-1' }, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'connected', scope: scopeA },
    webView: { viewKey: 'web-1-1', scope: scopeA },
  });
  const snapB = baseSnapshot({
    identity: { status: 'signed-in', user: { displayName: 'B', accountId: 'acc-2' }, viewKey: 'identity-2', signal: new AbortController().signal },
    runtime: { status: 'connected', scope: scopeB },
    webView: { viewKey: 'web-2-2', scope: scopeB },
  });

  for (const kind of ['web', 'desktop', 'mobile']) {
    const viewA = resolveMountedShellView(kind, snapA, INITIAL_SCOPE_LIFECYCLE_STATE);
    const viewB = resolveMountedShellView(kind, snapB, INITIAL_SCOPE_LIFECYCLE_STATE);
    assert.equal(viewA.mounted, true, kind);
    assert.equal(viewB.mounted, true, kind);
    assert.notEqual(viewA.viewKey, viewB.viewKey, kind);
  }
});

test('partial mock snapshots stay safely gated without throwing', () => {
  const partial = { runtime: { status: 'disconnected' }, webView: null };
  const lifecycle = reduceScopeLifecycleFromSnapshot(INITIAL_SCOPE_LIFECYCLE_STATE, partial);
  assert.deepEqual(resolveMountedShellView('web', partial, lifecycle), {
    mounted: false,
    viewKey: 'web-gate',
    scope: null,
  });
});
