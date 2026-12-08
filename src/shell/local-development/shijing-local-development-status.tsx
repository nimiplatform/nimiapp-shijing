import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getNimiShell, type NimiAppScope } from '@nimiplatform/app-shell';
import { Button, InlineAlert, StatusBadge } from '@nimiplatform/kit/ui';
import type { NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';
import { projectShijingAIConfig, type ShijingAIConfigEvidence } from '../ai/shijing-ai-config.ts';
import { SHIJING_MAIN_AI_SLOT_ID } from '../ai/shijing-runtime-ai.ts';
import { useShijingShell } from '../app-shell/nimi-shell-context.tsx';
import { normalizeShijingLocalAppError, type ShijingLocalAppErrorEvidence } from './shijing-local-app-runtime.ts';

// @nimi-authority: rule.shijing.product.r015
export function ShijingLocalDevelopmentStatus({
  scope,
  onReadinessChange,
  openOwnerConfiguration,
}: {
  scope: NimiAppScope;
  onReadinessChange: (ready: boolean | null) => void;
  openOwnerConfiguration?: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { slotVersion } = useShijingShell();
  const [aiConfigSnapshot, setAIConfigSnapshot] = useState<NimiAIConfigSnapshot | null>(null);
  const [operation, setOperation] = useState<ShijingLocalAppErrorEvidence | null>(null);
  const [busy, setBusy] = useState(false);
  const aiConfig = aiConfigSnapshot ? projectShijingAIConfig(aiConfigSnapshot) : null;

  const applyAIConfigSnapshot = useCallback((snapshot: NimiAIConfigSnapshot) => {
    scope.signal.throwIfAborted();
    setAIConfigSnapshot(snapshot);
    onReadinessChange(projectShijingAIConfig(snapshot).state === 'ready');
  }, [scope, onReadinessChange]);

  const refresh = useCallback(async () => {
    if (scope.signal.aborted) return;
    setBusy(true);
    setOperation(null);
    try {
      applyAIConfigSnapshot(await scope.client.aiConfig.get({ slotId: SHIJING_MAIN_AI_SLOT_ID }));
    } catch (error) {
      if (!scope.signal.aborted) setOperation(normalizeShijingLocalAppError(error));
    } finally {
      if (!scope.signal.aborted) setBusy(false);
    }
  }, [scope, applyAIConfigSnapshot]);

  useEffect(() => {
    void refresh();
  }, [refresh, slotVersion]);

  const handleConfigure = useCallback(() => {
    const shell = getNimiShell();
    if (shell?.ready) {
      shell.openModelDrawer('main');
      return;
    }
    if (openOwnerConfiguration) {
      void openOwnerConfiguration().catch((error) => {
        if (!scope.signal.aborted) setOperation(normalizeShijingLocalAppError(error));
      });
    }
  }, [openOwnerConfiguration, scope]);

  return (
    <div className="shijing-local-development" data-testid="shijing-local-development-status">
      <div className="shijing-local-development__topline">
        <StatusBadge tone={aiConfig?.state === 'ready' ? 'success' : aiConfig ? 'warning' : 'neutral'}>
          {t(aiConfigLabelKey(aiConfig))}
        </StatusBadge>
        <div className="shijing-local-development__actions">
          <nimi-model-pill slot-id="main" />
          <Button tone="secondary" size="sm" disabled={busy} onClick={handleConfigure}>
            {t('LocalDevelopment.configureAI')}
          </Button>
        </div>
      </div>
      {operation && (
        <InlineAlert tone="warning">
          <span>{t('LocalDevelopment.aiConfigIssue')}</span>
          <details className="shijing-local-development__technical">
            <summary>{t('LocalDevelopment.technicalDetails')}</summary>
            <code>{operation.reasonCode}</code>
            <code>{operation.actionHint}</code>
            <span>{operation.message}</span>
          </details>
        </InlineAlert>
      )}
      <div className="shijing-local-development__footer">
        <Button tone="secondary" size="sm" loading={busy} disabled={busy} onClick={() => void refresh()}>
          {t('LocalDevelopment.refresh')}
        </Button>
      </div>
    </div>
  );
}

function aiConfigLabelKey(evidence: ShijingAIConfigEvidence | null): string {
  if (!evidence) return 'LocalDevelopment.aiConfigChecking';
  if (evidence.state === 'ready') {
    return {
      local: 'LocalDevelopment.aiConfigReadyLocal',
      cloud: 'LocalDevelopment.aiConfigReadyCloud',
      external: 'LocalDevelopment.aiConfigReadyExternal',
    }[evidence.route];
  }
  if (evidence.state === 'not-configured') return 'LocalDevelopment.aiConfigNotConfigured';
  if (evidence.state === 'missing') return 'LocalDevelopment.aiConfigMissing';
  if (evidence.state === 'blocked') return 'LocalDevelopment.aiConfigBlocked';
  return 'LocalDevelopment.aiConfigUnavailable';
}
