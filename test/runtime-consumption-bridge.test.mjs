import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createShijingConversationChatBridge,
  createShijingRuntimeAiClient,
  generateShijingTextCandidate,
} from '../src/shell/ai/shijing-runtime-ai.ts';
import {
  validReading,
  validRijingOutput,
} from './_fixtures.mjs';

function clientReturning(text, calls) {
  return {
    ai: {
      scenario: {
        async execute(spec, options) {
          calls.push({ spec, options });
          return {
            output: {
              type: 'text-generate',
              items: [{ type: 'text', text }],
              finishReason: 'stop',
            },
            traceId: 'trace-shijing-1',
          };
        },
      },
    },
  };
}

function rijingPatch() {
  return {
    patch_kind: 'shijing.runtime_ai_wording_patch.v1',
    mirror_kind: 'rijing',
    summary: 'Runtime refined day.',
    daily_overview: 'Runtime refined overview.',
    concern_projections: [{
      concern_tag_ref: 'tag_love',
      summary: 'Runtime refined connection.',
      recommendations: ['Runtime recommendation.'],
    }],
  };
}

function promptRequest() {
  return {
    mirror_kind: 'rijing',
    system_prompt: 'system contract',
    user_prompt: 'user contract',
    schema_name: 'shijing.runtime_ai_wording_patch.rijing.v1',
    deterministic_output: validRijingOutput(),
  };
}

test('ShiJing text generation uses one bounded App self scenario execute request on slot main', async () => {
  const calls = [];
  const client = clientReturning('candidate text', calls);
  const controller = new AbortController();

  const text = await generateShijingTextCandidate({
    client,
    signal: controller.signal,
    system: 'system contract',
    user: 'user evidence',
  });

  assert.equal(text, 'candidate text');
  assert.deepEqual(calls, [{
    spec: {
      type: 'text-generate',
      messages: [
        { role: 'system', text: 'system contract' },
        { role: 'user', text: 'user evidence' },
      ],
    },
    options: {
      signal: controller.signal,
      selection: { slotId: 'main' },
    },
  }]);
  assert.equal('agents' in client, false);
  assert.equal('conversation' in client, false);
});

test('Runtime wording applies the direct scenario result without Agent framing', async () => {
  const calls = [];
  const client = clientReturning(JSON.stringify(rijingPatch()), calls);
  const runtimeAI = createShijingRuntimeAiClient({ client, signal: new AbortController().signal });

  const result = await runtimeAI.generate('rijing', promptRequest());

  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.output.summary, 'Runtime refined day.');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].spec.type, 'text-generate');
  assert.equal(calls[0].spec.messages[0].text, 'system contract');
  assert.equal(calls[0].spec.messages[1].text, 'user contract');
  assert.deepEqual(calls[0].options.selection, { slotId: 'main' });
  assert.equal(JSON.stringify(calls).includes('Agent transport framing'), false);
  assert.equal(JSON.stringify(calls).includes('<message'), false);
});

test('ShiJing-owned consultation remains grounded and uses no Runtime Agent conversation', async () => {
  const calls = [];
  const client = clientReturning('Grounded ShiJing answer.', calls);
  const bridge = createShijingConversationChatBridge({ client, signal: new AbortController().signal });

  const result = await bridge.send({
    user_message: 'What should I focus on?',
    source_readings: [validReading()],
    conversation_turns: [],
  });

  assert.deepEqual(result, { ok: true, text: 'Grounded ShiJing answer.' });
  assert.equal(calls.length, 1);
  assert.match(calls[0].spec.messages[0].text, /ShiJing 问镜/u);
  assert.match(calls[0].spec.messages[1].text, /What should I focus on/u);
  assert.deepEqual(calls[0].options.selection, { slotId: 'main' });
  assert.equal('agents' in client, false);
  assert.equal('conversation' in client, false);
});

test('typed scenario failures remain Runtime AI failures without fallback', async () => {
  const runtimeAI = createShijingRuntimeAiClient({
    client: {
      ai: {
        scenario: {
          async execute() {
            throw Object.assign(new Error('AI_CONFIG_NOT_FOUND'), {
              reasonCode: 'AI_CONFIG_NOT_FOUND',
            });
          },
        },
      },
    },
    signal: new AbortController().signal,
  });

  const result = await runtimeAI.generate('rijing', promptRequest());
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.failure.kind, 'runtime_unavailable');
    assert.match(result.failure.detail, /AI_CONFIG_NOT_FOUND/u);
    assert.equal(result.failure.reason_code, 'AI_CONFIG_NOT_FOUND');
  }
});

test('consultation preserves the owner recovery evidence on a failed scenario execute', async () => {
  const bridge = createShijingConversationChatBridge({
    client: {
      ai: {
        scenario: {
          async execute() {
            throw Object.assign(new Error('bounded failure'), {
              envelope: {
                code: 'runtime-permission-denied',
                reasonCode: 'app-operation-not-covered',
                actionHint: 'review_permissions',
              },
            });
          },
        },
      },
    },
    signal: new AbortController().signal,
  });
  const result = await bridge.send({ user_message: 'A question', source_readings: [validReading()], conversation_turns: [] });
  assert.equal(result.ok, false);
  assert.equal(result.error.runtime_code, 'runtime-permission-denied');
  assert.equal(result.error.reason_code, 'app-operation-not-covered');
  assert.equal(result.error.action_hint, 'review_permissions');
});
