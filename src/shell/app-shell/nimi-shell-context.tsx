import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiScopeChangeReason,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import {
  INITIAL_SCOPE_LIFECYCLE_STATE,
  reduceScopeLifecycleFromRevoked,
  reduceScopeLifecycleFromScopeChange,
  reduceScopeLifecycleFromSnapshot,
  type ShijingScopeLifecycleState,
} from './shell-scope-state.ts';

const INITIAL_SNAPSHOT: NimiAppSessionSnapshot = Object.freeze({
  identity: { status: 'checking' as const },
  runtime: { status: 'disconnected' as const },
  busy: 'none' as const,
  issue: null,
  pendingRevocation: false,
  webView: null,
});

export interface ShijingShellContextValue {
  readonly shell: NimiShellElement | null;
  readonly snapshot: NimiAppSessionSnapshot;
  readonly lifecycle: ShijingScopeLifecycleState;
  readonly slotVersion: number;
}

const ShijingShellContext = createContext<ShijingShellContextValue | null>(null);

function readInitialSnapshot(): NimiAppSessionSnapshot {
  const shell = getNimiShell();
  return shell?.ready ? shell.snapshot : INITIAL_SNAPSHOT;
}

export function ShijingShellProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [shell, setShell] = useState<NimiShellElement | null>(() => {
    const existing = getNimiShell();
    return existing?.ready ? existing : null;
  });
  const [snapshot, setSnapshot] = useState<NimiAppSessionSnapshot>(readInitialSnapshot);
  const [lifecycle, setLifecycle] = useState<ShijingScopeLifecycleState>(() =>
    reduceScopeLifecycleFromSnapshot(INITIAL_SCOPE_LIFECYCLE_STATE, readInitialSnapshot()),
  );
  const [slotVersion, setSlotVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let mountedShell: NimiShellElement | null = null;

    const onStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ readonly snapshot: NimiAppSessionSnapshot }>).detail;
      const next = detail?.snapshot ?? mountedShell?.snapshot;
      if (next) {
        setSnapshot(next);
        setLifecycle((previous) => reduceScopeLifecycleFromSnapshot(previous, next));
      }
    };
    const onScopeChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          readonly scope: NimiAppScope | null;
          readonly viewKey: string | null;
          readonly retained: boolean;
          readonly reason: NimiScopeChangeReason;
        }>
      ).detail;
      const next = mountedShell?.snapshot ?? INITIAL_SNAPSHOT;
      if (mountedShell) setSnapshot(next);
      if (detail?.reason) {
        setLifecycle((previous) => reduceScopeLifecycleFromScopeChange(previous, detail, next));
      } else if (mountedShell) {
        setLifecycle((previous) => reduceScopeLifecycleFromSnapshot(previous, next));
      }
    };
    const onRevoked = () => {
      if (mountedShell) setSnapshot(mountedShell.snapshot);
      setLifecycle(reduceScopeLifecycleFromRevoked());
    };
    const onSlotChange = () => {
      setSlotVersion((value) => value + 1);
    };

    const bindShell = (el: NimiShellElement) => {
      if (controller.signal.aborted) return;
      mountedShell = el;
      setShell(el);
      setSnapshot(el.snapshot);
      setLifecycle((previous) => reduceScopeLifecycleFromSnapshot(previous, el.snapshot));
      el.addEventListener('nimi:state-change', onStateChange);
      el.addEventListener('nimi:scope-change', onScopeChange);
      el.addEventListener('nimi:revoked', onRevoked);
      el.addEventListener('nimi:slot-change', onSlotChange);
    };

    const existing = getNimiShell();
    if (existing?.ready) {
      bindShell(existing);
    } else {
      void waitForNimiShell({ signal: controller.signal, timeoutMs: 0 })
        .then(bindShell)
        .catch(() => undefined);
    }

    return () => {
      controller.abort();
      if (mountedShell) {
        mountedShell.removeEventListener('nimi:state-change', onStateChange);
        mountedShell.removeEventListener('nimi:scope-change', onScopeChange);
        mountedShell.removeEventListener('nimi:revoked', onRevoked);
        mountedShell.removeEventListener('nimi:slot-change', onSlotChange);
      }
    };
  }, []);

  const value = useMemo<ShijingShellContextValue>(
    () => ({
      shell,
      snapshot,
      lifecycle,
      slotVersion,
    }),
    [shell, snapshot, lifecycle, slotVersion],
  );

  return <ShijingShellContext.Provider value={value}>{children}</ShijingShellContext.Provider>;
}

export function useShijingShell(): ShijingShellContextValue {
  const value = useContext(ShijingShellContext);
  if (!value) {
    throw new Error('useShijingShell must be used inside <ShijingShellProvider>');
  }
  return value;
}
