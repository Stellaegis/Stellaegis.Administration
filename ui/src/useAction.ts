import { useCallback, useState } from 'react';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { SessionEnded } from './session';

export type Action<A extends unknown[]> = {
  run: (...args: A) => Promise<void>;
  running: boolean;
  /** Why the last one failed; the next one clears it. */
  error: Error | undefined;
  clear: () => void;
};

/**
 * Runs what a button asks for, one at a time. The end of the session is not an error of the screen: the dialog over it says
 * so, and what was typed stays.
 */
export function useAction<A extends unknown[]>(act: (...args: A) => Promise<void>): Action<A> {
  const { sessionEnded, rightsChanged } = useAdministration();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<Error | undefined>();

  const run = async (...args: A) => {
    if (running) {
      return;
    }
    setRunning(true);
    setError(undefined);
    try {
      await act(...args);
    } catch (failure) {
      if (failure instanceof SessionEnded) {
        sessionEnded();
      } else {
        if (failure instanceof ApiError && failure.status === 403) {
          rightsChanged();
        }
        setError(failure instanceof Error ? failure : new Error(String(failure)));
      }
    } finally {
      setRunning(false);
    }
  };
  return { run, running, error, clear: useCallback(() => setError(undefined), []) };
}
