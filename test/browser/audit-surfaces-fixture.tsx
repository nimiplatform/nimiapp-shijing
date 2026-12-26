// Browser-only fixtures: real components, explicitly isolated test data and
// persistence. These do not claim protected Runtime or model acceptance.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { NimiThemeProvider, TooltipProvider } from '@nimiplatform/kit/ui';
import { InMemoryPersistenceAdapter } from '../../src/product/persistence/in-memory-adapter.ts';
import type { ClearResult, SaveResult } from '../../src/product/persistence/persistence-client.ts';
import type { ShiJingSpace } from '../../src/domain/shijing-space.ts';
import type { ConversationChatBridge } from '../../src/product/conversations/conversation-chat-bridge.ts';
import { ShijingNavigationProvider } from '../../src/product/navigation/app-navigation.tsx';
import { ShijingStoreProvider } from '../../src/product/state/shijing-store.tsx';
import { ShiJingTab } from '../../src/product/tabs/shijing-tab.tsx';
import { ShijingShell } from '../../src/product/shell/shijing-shell.tsx';
import { LunarBirthDatePicker, type LunarBirthDateChange } from '../../src/product/natal/lunar-birth-date-picker.tsx';
import { ShijingShellProvider, useShijingShell } from '../../src/shell/app-shell/nimi-shell-context.tsx';
import { i18n } from '../../src/shell/i18n/index.js';
import { validReading, validConversation, validConcernTag, validNatalInputs, validPerson, validShiJingSpace } from '../_fixtures.mjs';
import '../../src/styles.css';

const params = new URLSearchParams(location.search);
const base = validShiJingSpace({
  concern_tags: [validConcernTag('tag-career', { label: '#Career', parsed_topics: ['career'], prompt_text: 'Work' })],
  persons: params.has('no-persons') ? [] : [
    validPerson('person-partner', { display_name: 'Partner', relation: 'Spouse', natal_inputs: validNatalInputs({ calculation_sex: 'female' }) }),
  ],
  plan_items: ['2026-04-01T00:00:00Z', '2026-09-30T00:00:00Z', '2027-04-01T00:00:00Z'].map((planned_for, index) => ({
    id: `plan-${index}`, planned_for, body: ['Past intention', 'Current intention', 'Future intention'][index],
    person_refs: ['self'], concern_tag_refs: [], source: 'yuejing',
    created_at: '2026-03-01T00:00:00Z', updated_at: '2026-03-01T00:00:00Z',
  })),
});
const initial = {
  ...base,
  self_subject: { natal_inputs: validNatalInputs({ calculation_sex: 'male' }) },
  settings: { ...base.settings, ui_language: 'zh' as const },
};
const persistence = new InMemoryPersistenceAdapter(initial);
Object.assign(window, { auditTest: persistence });

class CountingPersistenceAdapter extends InMemoryPersistenceAdapter {
  private readonly metrics: { saves: number; clears: number };

  constructor(initialSpace: ShiJingSpace | null, metrics: { saves: number; clears: number }) {
    super(initialSpace);
    this.metrics = metrics;
  }

  override async save(snapshot: ShiJingSpace): Promise<SaveResult> {
    this.metrics.saves += 1;
    return super.save(snapshot);
  }

  override async clear(): Promise<ClearResult> {
    this.metrics.clears += 1;
    return super.clear();
  }
}

const recoverySpace = {
  ...initial, readings: [validReading({ id: 'r_01', concern_tag_refs: [] })], conversations: [validConversation()],
};

const throwingConversationBridge: ConversationChatBridge = {
  send: () => Promise.reject(new Error('unexpected transport crash')),
};

const failingConversationBridge: ConversationChatBridge = {
  send: async () => ({
    ok: false,
    error: {
      kind: 'generator_call_failed',
      detail: 'AI_CONFIG_NOT_FOUND',
      reason_code: 'AI_CONFIG_NOT_FOUND',
    },
  }),
};

function WebRecoveryFixture({
  shell = false,
  aiMode = 'default',
}: {
  readonly shell?: boolean;
  readonly aiMode?: 'default' | 'throw' | 'fail';
}) {
  const { slotVersion } = useShijingShell();
  const metricsRef = useRef({ saves: 0, clears: 0 });
  const createConnection = () => ({
    controller: new AbortController(),
    persistence: new CountingPersistenceAdapter(recoverySpace, metricsRef.current),
  });
  const [connection, setConnection] = useState<ReturnType<typeof createConnection> | null>(createConnection);
  useEffect(() => {
    Object.assign(window, { auditRecovery: metricsRef.current });
  }, []);
  return <ShijingNavigationProvider>
    <div style={shell ? { position: 'fixed', right: 8, bottom: 8, zIndex: 99999, display: 'flex', gap: 6 } : undefined}>
      <button type="button" onClick={() => {
        connection?.controller.abort();
        setConnection(null);
      }}>Pause test connection</button>
      <button type="button" onClick={() => setConnection(createConnection())}>Restore test connection</button>
    </div>
    <ShijingStoreProvider snapshot={recoverySpace} persistenceClient={connection?.persistence}
      connectionPaused={!connection} connectionSignal={connection?.controller.signal}
      conversationChatBridge={
        aiMode === 'throw'
          ? throwingConversationBridge
          : aiMode === 'fail'
            ? failingConversationBridge
            : undefined
      }
      aiConfigReady={slotVersion > 0}>
      <span hidden data-testid="slot-version">{slotVersion}</span>
      {shell ? <ShijingShell /> : <ShiJingTab />}
    </ShijingStoreProvider>
  </ShijingNavigationProvider>;
}

function KeyboardFixture() {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState<LunarBirthDateChange>({
    local_date_text: '1987-01-29', lunar_year: '1987', lunar_month: '1', lunar_day: '1', lunar_is_leap_month: 'normal',
  });
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  return open ? (
    <div role="dialog" aria-label="Birth details" style={{ padding: 32 }}>
      <LunarBirthDatePicker
        localDateText={value.local_date_text}
        lunarYear={value.lunar_year}
        lunarMonth={value.lunar_month}
        lunarDay={value.lunar_day}
        lunarIsLeapMonth={value.lunar_is_leap_month}
        onChange={setValue}
      />
      <output data-testid="lunar-selection">{JSON.stringify(value)}</output>
      <button type="button">Next field</button>
    </div>
  ) : <p>Parent closed</p>;
}

const sessionShell = document.createElement('nimi-shell');
Object.assign(sessionShell, { ready: true, snapshot: { runtime: { status: 'disconnected' }, webView: null } });
document.body.append(sessionShell);
await i18n.changeLanguage('zh');
createRoot(document.getElementById('root')!).render(
  <I18nextProvider i18n={i18n}>
    <NimiThemeProvider defaultScheme="light">
      <TooltipProvider>
        {params.get('surface') === 'keyboard' ? <KeyboardFixture /> : params.get('surface') === 'web-recovery' ? (
          <ShijingShellProvider>
            <WebRecoveryFixture
              aiMode={params.get('ai') === 'throw' ? 'throw' : params.get('ai') === 'fail' ? 'fail' : 'default'}
            />
          </ShijingShellProvider>
        ) : params.get('surface') === 'web-recovery-shell' ? (
          <ShijingShellProvider><WebRecoveryFixture shell /></ShijingShellProvider>
        ) : (
          <ShijingNavigationProvider>
            <ShijingStoreProvider snapshot={initial} persistenceClient={persistence} aiConfigReady={false}>
              <ShijingShell />
            </ShijingStoreProvider>
          </ShijingNavigationProvider>
        )}
      </TooltipProvider>
    </NimiThemeProvider>
  </I18nextProvider>,
);
