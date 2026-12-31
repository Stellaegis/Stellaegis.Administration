import type { Api } from './api';
import type { Delivery, Invitation } from './invitation';
import { queryOf, type Page, type Wanted } from './page.ts';

export type CompartmentState = 'active' | 'suspended' | 'terminated';

/** A compartment, as `GET registry/compartments/{compartment}` answers it. */
export type Compartment = {
  /** Its name in every address, which never changes. */
  compartment: string;
  displayName: string;
  status: CompartmentState;
  createdAt: string;
  /** The subject of its owner. */
  owner: string | null;
};

/** Somebody the registry knows. */
export type User = { subject: string; email: string; displayName: string; status: 'active' | 'deactivated' };

/** A member of a compartment, with who they are and their roles there. */
export type Member = User & { roles: string[]; grantedAt: string };

const COMPARTMENTS = '/registry/compartments';

type Listed<K extends string, T> = Record<K, T[]> & Omit<Page<T>, 'items'>;

export async function listCompartments(api: Api, wanted: Wanted, signal: AbortSignal): Promise<Page<Compartment>> {
  const { compartments, ...page } = await api.get<Listed<'compartments', Compartment>>(`/registry/search/compartments?${queryOf(wanted)}`, signal);
  return { ...page, items: compartments };
}

export async function listMembers(api: Api, compartment: string, wanted: Wanted, signal: AbortSignal): Promise<Page<Member>> {
  const { members, ...page } = await api.get<Listed<'members', Member>>(`/registry/search/members/${compartment}?${queryOf(wanted)}`, signal);
  return { ...page, items: members };
}

/** The first people whose name or address holds these words, `take` at most, and whether there are more. */
export async function findUsers(api: Api, search: string, take: number, signal: AbortSignal): Promise<{ users: User[]; more: boolean }> {
  const { users, continuationToken } = await api.get<Listed<'users', User>>(`/registry/search/users?${new URLSearchParams({ search, take: String(take) })}`, signal);
  return { users, more: continuationToken !== null };
}

export const readCompartment = (api: Api, compartment: string, signal: AbortSignal) => api.get<Compartment>(`${COMPARTMENTS}/${encodeURIComponent(compartment)}`, signal);

/** What people call these compartments, 100 at a time. */
export async function titlesOfCompartments(api: Api, names: string[], signal?: AbortSignal): Promise<Map<string, string>> {
  const wanted = [...new Set(names)];
  const titles = new Map<string, string>();
  for (let from = 0; from < wanted.length && !signal?.aborted; from += 100) {
    const found = await api.post<Compartment[]>('/registry/search/compartments/lookup', { compartments: wanted.slice(from, from + 100) });
    found.forEach(({ compartment, displayName }) => titles.set(compartment, displayName));
  }
  return titles;
}

export const createCompartment = (api: Api, compartment: { compartment: string; displayName: string; owner: string | null }) => api.post<Compartment>(COMPARTMENTS, compartment);

export const renameCompartment = (api: Api, compartment: string, displayName: string) => api.put<Compartment>(`${COMPARTMENTS}/${compartment}`, { displayName });

export const changeState = (api: Api, compartment: string, verb: 'suspend' | 'resume' | 'terminate') => api.post<Compartment>(`${COMPARTMENTS}/${compartment}/${verb}`);

export const designateOwner = (api: Api, compartment: string, subject: string) => api.put<void>(`${COMPARTMENTS}/${compartment}/owner/${subject}`);

/** Asks for another owner: nothing changes until somebody else validated it. */
export const replaceOwner = (api: Api, compartment: string, subject: string) => api.put<unknown>(`${COMPARTMENTS}/${compartment}/owner/rescue/${subject}`);

/** Adds a member with their first roles; done again after a refusal, it goes on from where it stopped. */
export async function addMember(api: Api, compartment: string, subject: string, roles: string[]): Promise<void> {
  const membership = `/registry/memberships/${compartment}/${subject}`;
  await api.put(membership);
  for (const role of roles) {
    await api.put(`${membership}/roles/${role}`);
  }
}

export const removeMember = (api: Api, compartment: string, subject: string) => api.delete(`/registry/memberships/${compartment}/${subject}`);

export const readInvitations = (api: Api, compartment: string, signal: AbortSignal) => api.get<Invitation[]>(`${COMPARTMENTS}/${compartment}/invitations`, signal);

/** Invites somebody; the token of the link comes back, this once, when it is handed over. */
export const inviteMember = async (api: Api, compartment: string, invitation: { email: string; roles: string[]; delivery: Delivery; designatesOwner: boolean }) =>
  (await api.post<{ token: string | null }>(`${COMPARTMENTS}/${compartment}/invitations`, invitation)).token;

export const cancelInvitation = (api: Api, id: string) => api.delete(`/registry/invitations/${id}`);

/** What an administrator does to a compartment. */
export type CompartmentGesture = 'rename' | 'designate' | 'replace' | 'suspend' | 'resume' | 'terminate';

const gestures: { gesture: CompartmentGesture; operations: string[]; when: (compartment: Pick<Compartment, 'status' | 'owner'>) => boolean }[] = [
  { gesture: 'rename', operations: ['compartments.rename'], when: () => true },
  // Both choose somebody among the people the registry knows.
  { gesture: 'designate', operations: ['ownership.designate', 'directory.read'], when: ({ owner }) => owner === null },
  { gesture: 'replace', operations: ['ownership.rescue', 'directory.read'], when: ({ owner }) => owner !== null },
  { gesture: 'suspend', operations: ['compartments.suspend'], when: ({ status }) => status === 'active' },
  { gesture: 'resume', operations: ['compartments.suspend'], when: ({ status }) => status === 'suspended' },
  { gesture: 'terminate', operations: ['compartments.terminate'], when: () => true },
];

/** What applies to a compartment as it is, for who may do it; nothing brings back one that is closed. */
export const gesturesOnCompartment = (compartment: Pick<Compartment, 'status' | 'owner'>, allowed: string[]): CompartmentGesture[] =>
  compartment.status === 'terminated'
    ? []
    : gestures.filter(({ operations, when }) => operations.every((operation) => allowed.includes(operation)) && when(compartment)).map(({ gesture }) => gesture);

const LONGEST_CODE = 63;

/** The code a name suggests: `Société Dupont & Fils` gives `societe-dupont-fils`. */
export const codeFrom = (displayName: string): string =>
  displayName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, LONGEST_CODE)
    .replace(/-+$/, '');

/** Whether the registry takes it: 3 to 63 lowercase letters, digits and single hyphens, from a letter to a letter or a digit. */
export const isCode = (code: string): boolean => /^(?!.*--)[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(code);
