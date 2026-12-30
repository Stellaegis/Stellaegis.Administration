import { subjectOf, type Account } from './accounts';
import type { Api } from './api';

/** An act that takes effect once somebody else validated it, as `GET registry/validations` answers it. */
export type Request = {
  actId: string;
  kind: 'platform_role' | 'role_definition' | 'ownership_rescue' | 'hand_delivery';
  subject: string | null;
  role: string | null;
  compartment: string | null;
  proposedAt: string;
  proposedBy: string;
  expiresAt: string;
  validatedBy: string | null;
  rejectedBy: string | null;
};

export const isOpen = (request: Request, now: Date) => !request.validatedBy && !request.rejectedBy && new Date(request.expiresAt) > now;

/** The requests still open, the oldest first: the route answers the closed ones too. */
export async function listRequests(api: Api, signal: AbortSignal): Promise<Request[]> {
  const requests = await api.get<Request[]>('/registry/validations', signal);
  const now = new Date();
  return requests.filter((request) => isOpen(request, now)).sort((a, b) => a.proposedAt.localeCompare(b.proposedAt));
}

export const decide = (api: Api, request: Request, decision: 'validate' | 'reject') => api.post<void>(`/registry/validations/${request.actId}/${decision}`);

const isPerson = (actor: string) => /^[0-9a-f]{32}$/i.test(actor);

/** The names behind the subjects the requests speak of, 100 at a time, as the route takes them. */
export async function namesIn(api: Api, requests: Request[], signal?: AbortSignal): Promise<Map<string, string>> {
  const ids = [...new Set(requests.flatMap(({ subject, proposedBy }) => [subject ?? '', proposedBy]).filter(isPerson))];
  const names = new Map<string, string>();
  for (let from = 0; from < ids.length && !signal?.aborted; from += 100) {
    const userUniqueIds = ids.slice(from, from + 100).map((id) => id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'));
    const { items } = await api.post<{ items: Account[] }>('/identity/users/lookup', { userUniqueIds });
    items.forEach((account) => names.set(subjectOf(account.userUniqueId), `${account.displayName} (${account.email})`));
  }
  return names;
}
