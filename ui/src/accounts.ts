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
export type Role = { name: string; displayName: string; scope: 'platform' | 'compartment' };

/** The role that goes with the ownership of a compartment: neither given nor taken back here. */
export const OWNER = 'owner';

/** What an application holds on behalf of a person, as `GET issuer/subjects/{subject}/sessions` answers it. */
export type SignedIn = { authorizationId: string; clientName: string; createdAt: string };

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
export const subjectOf = (id: string) => id.replaceAll('-', '').toLowerCase();

export const readPlatformRoles = (api: Api, id: string, signal: AbortSignal) => api.get<Operator>(`/registry/operators/${subjectOf(id)}`, signal);

export const readMemberships = (api: Api, id: string, signal: AbortSignal) => api.get<Membership[]>(`/registry/memberships/users/${subjectOf(id)}`, signal);

export const listRoles = (api: Api, signal: AbortSignal) => api.get<Role[]>('/registry/roles', signal);

export const readSessions = (api: Api, id: string, signal: AbortSignal) => api.get<SignedIn[]>(`/issuer/subjects/${subjectOf(id)}/sessions`, signal);

/**
 * The applications a person has open, each by the last access it was given. A page that keeps no refresh token asks for a new
 * one at each renewal: its accesses, taken one by one, would tell as many sessions.
 */
export const openApplications = (sessions: SignedIn[]): SignedIn[] => [
  ...sessions
    .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .reduce((last, session) => last.set(session.clientName, session), new Map<string, SignedIn>())
    .values(),
];

export const createAccount = (api: Api, person: { email: string; displayName: string }) => api.post<{ userUniqueId: string }>('/identity/users', person);

/** The only compartment of the application, by its name. */
export const readOnlyCompartment = async (api: Api, signal: AbortSignal) => (await api.get<{ compartment: string }[]>('/registry/compartments', signal))[0]?.compartment ?? null;

/** Gives a role of the platform; answers whether it waits for somebody else to validate it. */
export const givePlatformRole = async (api: Api, id: string, role: string) => (await api.put<object | undefined>(`/registry/operators/${subjectOf(id)}/roles/${role}`)) !== undefined;

export const takePlatformRole = (api: Api, id: string, role: string) => api.delete(`/registry/operators/${subjectOf(id)}/roles/${role}`);

export async function giveRole(api: Api, id: string, role: string, { compartment, member }: { compartment: string; member: boolean }): Promise<void> {
  const membership = `/registry/memberships/${compartment}/${subjectOf(id)}`;
  if (!member) {
    await api.put(membership);
  }
  await api.put(`${membership}/roles/${role}`);
}

export const takeRole = (api: Api, id: string, role: string, compartment: string) => api.delete(`/registry/memberships/${compartment}/${subjectOf(id)}/roles/${role}`);

/** What an administrator does to an account. */
export type Gesture = 'activation' | 'password' | 'unlock' | 'secondFactor' | 'signOut' | 'block' | 'unblock';

const gestures: { gesture: Gesture; operation: string; route: string; when: (account: Account, now: Date) => boolean }[] = [
  { gesture: 'activation', operation: 'users.create', route: 'activation', when: (account) => account.isEnabled && !account.isActivated },
  { gesture: 'unlock', operation: 'users.recover', route: 'reset-failed-logins', when: (account, now) => stateOf(account, now) === 'locked' },
  // To an address never proven, the route sends no link: it could reach somebody else.
  { gesture: 'password', operation: 'users.recover', route: 'password-reset', when: (account) => account.isEnabled && account.isActivated && account.emailVerified },
  { gesture: 'secondFactor', operation: 'users.recover', route: 'reset-mfa', when: (account) => account.mfaEnabled },
  { gesture: 'signOut', operation: 'users.recover', route: 'sign-out', when: (account) => account.isEnabled && account.isActivated },
  { gesture: 'block', operation: 'users.block', route: 'block', when: (account) => account.isEnabled },
  { gesture: 'unblock', operation: 'users.block', route: 'unblock', when: (account) => !account.isEnabled },
];

/** What applies to an account as it is, for who may do it. */
export const gesturesOn = (account: Account, allowed: string[], now: Date): Gesture[] =>
  gestures.filter(({ operation, when }) => allowed.includes(operation) && when(account, now)).map(({ gesture }) => gesture);

export const doTo = (api: Api, id: string, gesture: Gesture) =>
  api.post<unknown>(`/identity/users/${encodeURIComponent(id)}/${gestures.find((known) => known.gesture === gesture)?.route}`);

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
