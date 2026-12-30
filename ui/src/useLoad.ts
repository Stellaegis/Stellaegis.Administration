import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { SessionEnded } from './session';

export type Loaded<T> = {
  /** The last answer, kept while the next one is awaited. */
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  again: () => void;
};

/**
 * Reads what `key` names, again each time it changes; an answer that arrives after the next question is dropped. The end
 * of the session is not an error of the screen: the dialog over it says so.
 */
export function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Loaded<T> {
  const { sessionEnded, rightsChanged } = useAdministration();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ question: string; data?: T; error?: Error }>({ question: '' });
  const question = `${attempt} ${key}`;

  const ask = useEffectEvent((signal: AbortSignal) => load(signal));
  const refused = useEffectEvent((error: unknown) => {
    if (error instanceof SessionEnded) {
      sessionEnded();
      return;
    }
    if (error instanceof ApiError && error.status === 403) {
      rightsChanged();
    }
    setAnswer((last) => ({ question, data: last.data, error: error instanceof Error ? error : new Error(String(error)) }));
  });

  useEffect(() => {
    const controller = new AbortController();
    ask(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setAnswer({ question, data });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          refused(error);
        }
      },
    );
    return () => controller.abort();
  }, [question]);

  const loading = answer.question !== question;
  return { data: answer.data, error: loading ? undefined : answer.error, loading, again: useCallback(() => setAttempt((count) => count + 1), []) };
}
