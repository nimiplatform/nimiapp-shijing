import { useEffect, useMemo, useState } from 'react';
import type { NimiAppScope } from '@nimiplatform/app-shell';
import { projectShijingAIConfig } from '../ai/shijing-ai-config.ts';
import { buildEmptyShiJingSpace } from '../../product/dev/initial-space.ts';
import { ShijingShell } from '../../product/shell/shijing-shell.tsx';
import { ShijingStoreProvider } from '../../product/state/shijing-store.tsx';
import { ShellLayout } from '../app-shell/shell-layout.js';
import { useShijingShell } from '../app-shell/nimi-shell-context.tsx';
import {
  createShijingConversationChatBridge,
  createShijingRuntimeAiClient,
  SHIJING_MAIN_AI_SLOT_ID,
} from '../ai/shijing-runtime-ai.ts';
import { ShijingRuntimeStoragePersistenceClient } from '../persistence/shijing-runtime-storage.ts';
import type { ShijingPlatform } from '../mount-shijing.js';
import { openShijingRuntimeAiRecovery } from '../ai/shijing-ai-recovery.ts';

/**
 * This route is reachable only after the protected local-app carrier reports
 * an admitted connection. Product data uses the same Runtime-owned
 * current-account-plus-Registered-App-Subject partition as installed Apps.
 */
// @nimi-authority: rule.shijing.product.r002
export function ProductArea({ scope, platform }: { scope: NimiAppScope | null; platform: ShijingPlatform }) {
  const { shell, slotVersion } = useShijingShell();
  const [aiConfigReady, setAiConfigReady] = useState<boolean | null>(null);
  const shijingPersistenceClient = useMemo(() => scope && new ShijingRuntimeStoragePersistenceClient(scope), [scope]);
  const activity = useMemo(() => scope && ({
    async put(input: Parameters<NimiAppScope['client']['activity']['put']>[0]) {
      scope.signal.throwIfAborted();
      const result = await scope.client.activity.put(input);
      scope.signal.throwIfAborted();
      return result;
    },
  }), [scope]);

  useEffect(() => {
    setAiConfigReady(null);
    if (!scope) return;
    let live = true;
    void scope.client.aiConfig.get({ slotId: SHIJING_MAIN_AI_SLOT_ID })
      .then((snapshot) => {
        if (live && !scope.signal.aborted) setAiConfigReady(projectShijingAIConfig(snapshot).state === 'ready');
      })
      .catch(() => {
        if (live && !scope.signal.aborted) setAiConfigReady(null);
      });
    return () => { live = false; };
  }, [scope, slotVersion]);

  const snapshot = useMemo(
    () => buildEmptyShiJingSpace('local-development-space'),
    [],
  );
  const runtimeAiClient = useMemo(
    () => scope ? createShijingRuntimeAiClient(scope) : undefined,
    [scope],
  );
  const conversationChatBridge = useMemo(
    () => scope ? createShijingConversationChatBridge(scope) : undefined,
    [scope],
  );
  return (
    <div className="shijing-local-development-shell" data-testid="shijing-product-area">
      <ShellLayout>
        <ShijingStoreProvider
          snapshot={snapshot}
          connectionPaused={scope === null}
          connectionSignal={scope?.signal}
          persistenceClient={shijingPersistenceClient}
          runtimeAiClient={runtimeAiClient}
          conversationChatBridge={conversationChatBridge}
          aiConfigReady={aiConfigReady}
          openRuntimeAiRecovery={shell ? (kind) => openShijingRuntimeAiRecovery(kind, shell, platform) : undefined}
        >
          <ShijingShell activity={activity} />
        </ShijingStoreProvider>
      </ShellLayout>
    </div>
  );
}
