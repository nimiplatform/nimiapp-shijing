import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppSessionSnapshot,
  type NimiShellElement,
} from '@nimiplatform/app-shell';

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
  const [slotVersion, setSlotVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let mountedShell: NimiShellElement | null = null;

    const onStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ readonly snapshot: NimiAppSessionSnapshot }>).detail;
      if (detail?.snapshot) {
        setSnapshot(detail.snapshot);
      } else if (mountedShell) {
        setSnapshot(mountedShell.snapshot);
      }
    };
    const onScopeChange = () => {
      if (mountedShell) setSnapshot(mountedShell.snapshot);
    };
    const onSlotChange = () => {
      setSlotVersion((value) => value + 1);
    };

    const bindShell = (el: NimiShellElement) => {
      if (controller.signal.aborted) return;
      mountedShell = el;
      setShell(el);
      setSnapshot(el.snapshot);
      el.addEventListener('nimi:state-change', onStateChange);
      el.addEventListener('nimi:scope-change', onScopeChange);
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
        mountedShell.removeEventListener('nimi:slot-change', onSlotChange);
      }
    };
  }, []);

  const value = useMemo<ShijingShellContextValue>(
    () => ({
      shell,
      snapshot,
      slotVersion,
    }),
    [shell, snapshot, slotVersion],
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
