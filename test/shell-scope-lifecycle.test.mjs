import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveMountedShellView } from '../src/shell/app-shell/shell-scope-state.ts';

const connection = (viewKey) => ({ viewKey, signal: new AbortController().signal });
const admitted = (scope, viewKey = scope.viewKey) => ({
  revoked: false, view: { viewKey, scope },
});

test('cold visits, manual disconnect, sign-out and revocation keep private views unmounted', () => {
  for (const platform of ['web', 'desktop', 'mobile']) {
    const gate = { mounted: false, viewKey: platform + '-gate', scope: null };
    for (const state of [
      { revoked: false, view: null, identity: { status: 'checking' } },
      { revoked: false, view: null, runtime: { status: 'disconnected', reason: 'manual-disconnect' } },
      { revoked: false, view: null, identity: { status: 'signed-out' } },
      { revoked: true, view: null, issue: null, pendingRevocation: false },
      { revoked: true, view: null, pendingRevocation: true, runtime: { status: 'disconnected', reason: 'signed-out' } },
    ]) assert.deepEqual(resolveMountedShellView(platform, state), gate);
  }
});

test('a retained Web view keeps the reading mounted without a live scope until reconnect', () => {
  const initial = resolveMountedShellView('web', admitted(connection('connection-1'), 'web-1'));
  const paused = admitted(null, 'web-1');
  assert.deepEqual(resolveMountedShellView('web', paused), { mounted: true, viewKey: initial.viewKey, scope: null });
  for (const platform of ['desktop', 'mobile']) assert.equal(resolveMountedShellView(platform, paused).mounted, false);
  const fresh = connection('connection-2');
  assert.deepEqual(resolveMountedShellView('web', admitted(fresh, 'web-1')),
    { mounted: true, viewKey: initial.viewKey, scope: fresh });
});

test('newly admitted views reset navigation on all carriers', () => {
  for (const platform of ['web', 'desktop', 'mobile']) {
    const first = resolveMountedShellView(platform, admitted(connection('connection-1')));
    const second = resolveMountedShellView(platform, admitted(connection('connection-2')));
    assert.ok(first.mounted && second.mounted);
    assert.notEqual(first.viewKey, second.viewKey);
  }
});
