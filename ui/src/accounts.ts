import type { Api } from './api';

/** An account, as `GET identity/users` answers it. */
export type Account = {
  userUniqueId: string;
  email: string;
  displayName: string;
  isEnabled: boolean;
  isActivated: boolean;
  emailVerified: boolean;
  mfaEnabled: boolean;
  blockedUntil: string | null;
  failedLoginCount: number;
  lastLogin: string | null;
  createdAt: string;
};

export type AccountPage = { items: Account[]; totalCount: number; continuationToken: string | null };

/** A role held on the platform, or in a compartment, by its name. */
export type Operator = { subject: string; roles: string[] };
export type Membership = { compartment: string; roles: string[] };
export type Role = { name: string; displayName: string };

export const PAGE_SIZE = 50;

/** What a search takes (AccountSearchService). */
export const SEARCH_LENGTH = 200;

export function listAccounts(api: Api, { search, after }: { search: string; after: string }, signal: AbortSignal): Promise<AccountPage> {
  const query = new URLSearchParams({ take: String(PAGE_SIZE) });
  if (search) {
    query.set('search', search);
  }
  if (after) {
    query.set('continuationToken', after);
  }
  return api.get<AccountPage>(`/identity/users?${query}`, signal);
}

export const readAccount = (api: Api, id: string, signal: AbortSignal) => api.get<Account>(`/identity/users/${encodeURIComponent(id)}`, signal);

/** The registry knows a person by the `sub` of their tokens: the identity of the account, without its hyphens. */
const subjectOf = (id: string) => encodeURIComponent(id.replaceAll('-', ''));

export const readPlatformRoles = (api: Api, id: string, signal: AbortSignal) => api.get<Operator>(`/registry/operators/${subjectOf(id)}`, signal);

export const readMemberships = (api: Api, id: string, signal: AbortSignal) => api.get<Membership[]>(`/registry/memberships/users/${subjectOf(id)}`, signal);

export const listRoles = (api: Api, signal: AbortSignal) => api.get<Role[]>('/registry/roles', signal);

/** The one state a list shows, the most serious first. */
export type AccountState = 'blocked' | 'locked' | 'awaitingActivation' | 'active';

export function stateOf(account: Pick<Account, 'isEnabled' | 'isActivated' | 'blockedUntil'>, now: Date): AccountState {
  if (!account.isEnabled) {
    return 'blocked';
  }
  // Too many failed sign-ins: it opens again by itself.
  if (account.blockedUntil && new Date(account.blockedUntil) > now) {
    return 'locked';
  }
  return account.isActivated ? 'active' : 'awaitingActivation';
}
