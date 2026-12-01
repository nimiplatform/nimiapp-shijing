import { useEffect, useState } from 'react';

export function useDeleteConfirmation<T>(runtimeReady: boolean) {
  const [target, setTarget] = useState<T | null>(null);

  // A destructive confirmation belongs to the view that opened it. Require
  // a fresh selection after that view loses its connection.
  useEffect(() => {
    if (!runtimeReady) setTarget(null);
  }, [runtimeReady]);

  return [runtimeReady ? target : null, setTarget] as const;
}
