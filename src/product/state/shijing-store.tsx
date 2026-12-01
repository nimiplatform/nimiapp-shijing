// W04 — React Context wrapper around the pure reducer in
// `shijing-state.ts`. Persistence loads on mount and a debounced save
// fires on every snapshot/replace. Runtime AI wiring is W03; conversation
// chat bridge wiring is W06d.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import type { ShiJingSpace } from '../../domain/shijing-space.ts';
import type { OpenRuntimeAiRecovery } from '../../domain/reading.ts';
import {
  createInitialState,
  shijingReducer,
  type ShijingAction,
  type ShijingViewState,
} from './shijing-state.ts';
import type { PersistenceClient } from '../persistence/persistence-client.ts';
import {
  createDebouncedSaver,
  loadInitialSnapshot,
  saveSnapshotNow,
  type DebouncedSaver,
  type PersistenceLifecycleStatus,
} from './persistence-bridge.ts';
import {
  createUnavailableRuntimeAiClient,
  type RuntimeAiClient,
} from '../astrology/runtime-ai-client.ts';
import {
  createUnavailableConversationChatBridge,
  type ConversationChatBridge,
} from '../conversations/conversation-chat-bridge.ts';
import {
  createUnavailablePresenceVerificationClient,
  type PresenceVerificationClient,
} from '../privacy/presence-verification.ts';
import { describePersistenceError } from '../persistence/persistence-error-detail.ts';
import { useProductCopy } from '../i18n/copy.ts';
import { useShijingNavigation } from '../navigation/app-navigation.tsx';

type ShijingTransientAction = Exclude<ShijingAction, { readonly type: 'snapshot/replace' }>;
type InitialPersistenceLoadState = 'pending' | 'ready' | 'failed';

interface ShijingStoreValue {
  readonly state: ShijingViewState;
  readonly dispatch: Dispatch<ShijingTransientAction>;
  readonly replace_snapshot: (snapshot: ShiJingSpace) => Promise<PersistenceLifecycleStatus>;
  readonly persistence_status: PersistenceLifecycleStatus;
  readonly retry_load: (() => void) | null;
  readonly persistence_client: PersistenceClient | null;
  readonly runtime_ai_client: RuntimeAiClient;
  readonly conversation_chat_bridge: ConversationChatBridge;
  readonly presence_verification_client: PresenceVerificationClient;
  // App AIConfig readiness mirrored from the shell app store: null = not yet
  // observed, false = observed not-ready, true = observed ready.
  readonly runtime_ready: boolean;
  readonly connection_signal?: AbortSignal;
  readonly ai_config_ready: boolean | null;
  readonly open_runtime_ai_recovery: OpenRuntimeAiRecovery | null;
  readonly open_model_settings: (() => void) | null;
}

const ShijingStoreContext = createContext<ShijingStoreValue | null>(null);

function productUnmountedStatus(client: PersistenceClient): PersistenceLifecycleStatus {
  return {
    kind: 'error',
    adapter: client.adapter_kind,
    error: { kind: 'save_write_failed', adapter: client.adapter_kind, cause: 'shijing_product_unmounted' },
  };
}

interface ShijingStoreProviderProps {
  readonly snapshot: ShiJingSpace;
  readonly connectionPaused?: boolean;
  readonly connectionSignal?: AbortSignal;
  readonly persistenceClient?: PersistenceClient | null;
  readonly persistenceDebounceMs?: number;
  readonly runtimeAiClient?: RuntimeAiClient;
  readonly conversationChatBridge?: ConversationChatBridge;
  readonly presenceVerificationClient?: PresenceVerificationClient;
  readonly aiConfigReady?: boolean | null;
  readonly openRuntimeAiRecovery?: OpenRuntimeAiRecovery;
  readonly openModelSettings?: () => void;
  readonly children: ReactNode;
}

export function ShijingStoreProvider(props: ShijingStoreProviderProps) {
  const { initialize } = useShijingNavigation();
  const [state, rawDispatch] = useReducer(
    shijingReducer,
    createInitialState(props.snapshot),
  );
  const [persistenceStatus, setPersistenceStatus] = useState<PersistenceLifecycleStatus>(() =>
    props.persistenceClient
      ? { kind: 'loading', adapter: props.persistenceClient.adapter_kind }
      : { kind: 'idle' },
  );
  const [initialPersistenceLoadState, setInitialPersistenceLoadState] =
    useState<InitialPersistenceLoadState>(props.persistenceClient ? 'pending' : 'ready');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const retryLoad = useCallback(() => setLoadAttempt(attempt => attempt + 1), []);
  const canRetryLoad = !props.connectionPaused && !!props.persistenceClient && (
    initialPersistenceLoadState === 'failed'
    || (persistenceStatus.kind === 'error' && persistenceStatus.error.kind === 'save_write_failed')
  );
  const [loadedClient, setLoadedClient] = useState<PersistenceClient | null>(null);
  const loadedOnce = useRef(false);
  const runtimeReady = !props.connectionPaused && (!props.persistenceClient || loadedClient === props.persistenceClient);
  const saverRef = useRef<DebouncedSaver | null>(null);
  const lastSavedRef = useRef<ShiJingSpace | null>(null);
  // Once the product unmounts (including after the Nimi session was
  // invalidated), work that is still running must not write this space.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (props.connectionPaused) {
      setLoadedClient(null);
      return;
    }
    if (!props.persistenceClient) {
      initialize(props.snapshot);
      saverRef.current = null;
      lastSavedRef.current = null;
      setInitialPersistenceLoadState('ready');
      return;
    }
    const client = props.persistenceClient;
    setLoadedClient(null);
    setPersistenceStatus({ kind: 'loading', adapter: client.adapter_kind });
    setInitialPersistenceLoadState('pending');
    lastSavedRef.current = null;
    let cancelled = false;
    saverRef.current = createDebouncedSaver(client, {
      delay_ms: props.persistenceDebounceMs ?? 300,
      on_status: setPersistenceStatus,
    });
    void loadInitialSnapshot(client).then((outcome) => {
      if (cancelled || props.connectionSignal?.aborted) return;
      if (outcome.status.kind === 'loaded' && outcome.snapshot) {
        rawDispatch({
          type: 'snapshot/replace',
          snapshot: outcome.snapshot,
        });
        lastSavedRef.current = outcome.snapshot;
        initialize(outcome.snapshot);
      } else if (outcome.status.kind === 'loaded') {
        rawDispatch({ type: 'snapshot/replace', snapshot: props.snapshot });
        lastSavedRef.current = props.snapshot;
        initialize(props.snapshot);
      }
      if (outcome.status.kind === 'loaded') {
        loadedOnce.current = true;
        setLoadedClient(client);
      }
      setPersistenceStatus(outcome.status);
      setInitialPersistenceLoadState(outcome.status.kind === 'loaded' ? 'ready' : 'failed');
    });
    return () => {
      cancelled = true;
      const saver = saverRef.current;
      if (saver) saver.cancel();
      saverRef.current = null;
      lastSavedRef.current = null;
    };
  }, [loadAttempt, props.connectionPaused, props.connectionSignal, props.persistenceClient, props.persistenceDebounceMs, props.snapshot, initialize]);

  const replaceSnapshot = useCallback(async (snapshot: ShiJingSpace): Promise<PersistenceLifecycleStatus> => {
    const client = props.persistenceClient;
    const saver = saverRef.current;
    if (props.connectionPaused || props.connectionSignal?.aborted) {
      return { kind: 'error', adapter: 'nimi_storage', error: { kind: 'save_write_failed', adapter: 'nimi_storage', cause: 'runtime_connection_lost' } };
    }
    if (!client) {
      rawDispatch({ type: 'snapshot/replace', snapshot });
      return { kind: 'idle' };
    }
    if (!mountedRef.current) {
      return productUnmountedStatus(client);
    }
    if (!runtimeReady || initialPersistenceLoadState !== 'ready') {
      return persistenceStatus.kind === 'error'
        ? persistenceStatus
        : { kind: 'loading', adapter: client.adapter_kind };
    }
    if (saver) {
      await saver.flush();
    }
    if (!mountedRef.current) {
      return productUnmountedStatus(client);
    }
    const signal = props.connectionSignal;
    if (signal?.aborted) return productUnmountedStatus(client);
    const status = await saveSnapshotNow(client, snapshot, next => {
      if (mountedRef.current && !signal?.aborted) setPersistenceStatus(next);
    });
    if (!mountedRef.current || signal?.aborted) return productUnmountedStatus(client);
    if (status.kind !== 'saved') return status;
    lastSavedRef.current = snapshot;
    rawDispatch({ type: 'snapshot/replace', snapshot });
    return status;
  }, [initialPersistenceLoadState, persistenceStatus, props.connectionPaused, props.connectionSignal, props.persistenceClient, runtimeReady]);

  const dispatch = useCallback<Dispatch<ShijingTransientAction>>((action) => {
    rawDispatch(action);
  }, []);

  useEffect(() => {
    function flushPendingPersistence() {
      void saverRef.current?.flush();
    }
    window.addEventListener('pagehide', flushPendingPersistence);
    window.addEventListener('beforeunload', flushPendingPersistence);
    return () => {
      window.removeEventListener('pagehide', flushPendingPersistence);
      window.removeEventListener('beforeunload', flushPendingPersistence);
    };
  }, []);

  const runtimeAiClient = useMemo<RuntimeAiClient>(
    () => props.runtimeAiClient ?? createUnavailableRuntimeAiClient('ShiJing Runtime AI client is not configured.'),
    [props.runtimeAiClient],
  );

  const conversationChatBridge = useMemo<ConversationChatBridge>(
    () => props.conversationChatBridge ?? createUnavailableConversationChatBridge(),
    [props.conversationChatBridge],
  );

  const presenceVerificationClient = useMemo<PresenceVerificationClient>(
    () =>
      props.presenceVerificationClient
        ?? createUnavailablePresenceVerificationClient('shijing_presence_verification_unconfigured'),
    [props.presenceVerificationClient],
  );

  const value = useMemo<ShijingStoreValue>(
    () => ({
      state,
      dispatch,
      replace_snapshot: replaceSnapshot,
      persistence_status: persistenceStatus,
      retry_load: canRetryLoad ? retryLoad : null,
      persistence_client: props.persistenceClient ?? null,
      runtime_ai_client: runtimeAiClient,
      conversation_chat_bridge: conversationChatBridge,
      presence_verification_client: presenceVerificationClient,
      runtime_ready: runtimeReady,
      connection_signal: props.connectionSignal,
      ai_config_ready: props.aiConfigReady ?? null,
      open_runtime_ai_recovery: props.openRuntimeAiRecovery ?? null,
      open_model_settings: props.openModelSettings ?? null,
    }),
    [
      state,
      dispatch,
      replaceSnapshot,
      persistenceStatus,
      props.persistenceClient,
      canRetryLoad, retryLoad,
      runtimeAiClient,
      conversationChatBridge,
      presenceVerificationClient,
      props.aiConfigReady,
      props.connectionSignal,
      runtimeReady,
      props.openRuntimeAiRecovery,
      props.openModelSettings,
    ],
  );

  const hasPersistenceClient = props.persistenceClient !== null && props.persistenceClient !== undefined;
  const initialPersistenceLoadPending =
    !loadedOnce.current && (props.connectionPaused || (hasPersistenceClient && initialPersistenceLoadState === 'pending'));
  const initialPersistenceLoadFailed =
    !loadedOnce.current && hasPersistenceClient && initialPersistenceLoadState === 'failed';

  return (
    <ShijingStoreContext.Provider value={value}>
      {initialPersistenceLoadPending
        ? null
        : initialPersistenceLoadFailed && persistenceStatus.kind === 'error'
          ? <InitialPersistenceFailure status={persistenceStatus} />
          : props.children}
    </ShijingStoreContext.Provider>
  );
}

export function InitialPersistenceFailure(props: {
  readonly status: Extract<PersistenceLifecycleStatus, { readonly kind: 'error' }>;
}) {
  const copy = useProductCopy();
  const { retry_load } = useShijingStore();
  return (
    <p className="shijing-shell__error" role="alert" data-testid="shijing-persistence-load-failed">
      {copy.shell.persistenceFailed(describePersistenceError(props.status.error))}
      {retry_load && <button type="button" onClick={retry_load}>{copy.shell.retryLoad}</button>}
    </p>
  );
}

export function useShijingStore(): ShijingStoreValue {
  const value = useContext(ShijingStoreContext);
  if (!value) {
    throw new Error('useShijingStore must be used inside <ShijingStoreProvider>');
  }
  return value;
}
