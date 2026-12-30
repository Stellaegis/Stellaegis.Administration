import { ApiError } from './api';

/** Why a route refused: in the words of the screen for a code it knows, in those of the route otherwise. */
export function refusalIn(error: Error, words: Record<string, string>): string {
  const code = error instanceof ApiError ? error.code : undefined;
  return (code && words[code]) || error.message;
}
