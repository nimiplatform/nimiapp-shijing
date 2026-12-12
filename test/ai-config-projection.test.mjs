import assert from 'node:assert/strict';
import test from 'node:test';

import {
  projectShijingAIConfig,
} from '../src/shell/ai/shijing-ai-config.ts';

function localSnapshot({
  selectedLoadoutRef = 'shijing-text',
  state = 'ready',
} = {}) {
  return {
    config: {
      owner: { owner: { oneofKind: 'app', app: { appId: 'nimi.shijing' } } },
      capabilities: [{
        capabilityContract: 'text.generate',
        requiredFeatures: [],
        route: { oneofKind: 'local', local: {} },
      }],
    },
    revision: '1',
    effectiveSelections: [{
      capabilityContract: 'text.generate',
      state,
      resource: state === 'ready' ? {
        oneofKind: 'local',
        local: {
          loadoutRef: selectedLoadoutRef,
          label: 'ShiJing text',
          capabilityContract: 'text.generate',
          implementation: { implementationId: 'text', driverId: 'local', driverDialect: 'test/local/v1' },
          supportedFeatures: [],
          state: 'ready',
          reasons: [],
        },
      } : null,
      reasons: state === 'ready' ? [] : ['AI_LOADOUT_NOT_READY'],
    }],
  };
}

test('ShiJing reports canonical App AIConfig absence', () => {
  assert.deepEqual(projectShijingAIConfig({
    config: null,
    revision: '0',
    effectiveSelections: [],
  }), { state: 'not-configured' });
});

test('ShiJing reports the Runtime-selected ready App-local resource', () => {
  assert.deepEqual(projectShijingAIConfig(localSnapshot()), {
    state: 'ready',
    route: 'local',
  });
});

test('external AIConfig is ready only for the configured executor and target', () => {
  const snapshot = localSnapshot();
  snapshot.config.capabilities[0].route = {
    oneofKind: 'external',
    external: { executorRef: 'personal-executor', targetRef: 'reading-model' },
  };
  const executor = {
    executorRef: 'personal-executor', displayName: 'My executor',
    adapterKind: 'ollama', locality: 'lan', state: 'ready', reasons: [],
  };
  const target = {
    ...executor, targetRef: 'reading-model', displayName: 'Reading model',
    capabilityContract: 'text.generate', supportedFeatures: [],
  };
  snapshot.effectiveSelections[0].resource = { oneofKind: 'external', external: { executor, target } };
  assert.deepEqual(projectShijingAIConfig(snapshot), { state: 'ready', route: 'external' });

  target.targetRef = 'previous-model';
  assert.deepEqual(projectShijingAIConfig(snapshot), { state: 'unavailable', reasonCode: 'ai-config-effective-ref-mismatch' });
  target.targetRef = 'reading-model';
  executor.executorRef = 'previous-executor';
  assert.deepEqual(projectShijingAIConfig(snapshot), { state: 'unavailable', reasonCode: 'ai-config-effective-ref-mismatch' });
});

test('ShiJing keeps blocked and stale effective facts non-ready', () => {
  assert.deepEqual(projectShijingAIConfig(localSnapshot({ state: 'blocked' })), {
    state: 'blocked',
    reasonCode: 'AI_LOADOUT_NOT_READY',
  });
  assert.deepEqual(projectShijingAIConfig(localSnapshot({ selectedLoadoutRef: 'other-loadout' })), {
    state: 'ready',
    route: 'local',
  });
});

test('model recovery uses the active shell and access recovery uses the current carrier', async () => {
  const { openShijingRuntimeAiRecovery } = await import('../src/shell/ai/shijing-ai-recovery.ts');
  const actions = [];
  const shell = {
    openCenter: target => actions.push(target),
    session: { async recheck() { actions.push('recheck'); } },
  };
  const desktop = { kind: 'desktop', async openAccess() { actions.push('desktop'); } };
  await openShijingRuntimeAiRecovery('model_configuration', shell, desktop);
  await openShijingRuntimeAiRecovery('provider_product_activation', shell, { kind: 'mobile' });
  await openShijingRuntimeAiRecovery('runtime_access', shell, { kind: 'web' });
  await openShijingRuntimeAiRecovery('runtime_access', shell, desktop);
  const model = { section: 'models', slotId: 'main' };
  assert.deepEqual(actions, [model, model, 'recheck', 'desktop']);
});
