import type { Api } from './api';

/** An operation in an application: what a role holds. */
export type Permission = { application: string; operation: string };

/** The roles a role lets its holder give. */
export type Assignable = { compartment: 'none' | 'business' | 'all'; platform: boolean; roles: string[] };

export type Category = 'administration' | 'business';

export type RoleDefinition = {
  scope: 'platform' | 'compartment';
  category: Category;
  displayName: string;
  operations: Permission[];
  assignable: Assignable;
};

/** A role, as `GET registry/roles` answers it. */
export type Role = RoleDefinition & {
  name: string;
  /** The application that declares it; none for a role made by hand, and for that of the owner. */
  application: string | null;
};

/** An application that shares the base, as `GET registry/applications` answers it. */
export type Application = { application: string; names: Record<string, string> };

/** The role that goes with the ownership of a compartment: neither given nor taken back here. */
export const OWNER = 'owner';

/** The code of the base, an application like the others. */
const BASE = 'stellaegis';

export const listRoles = (api: Api, signal: AbortSignal) => api.get<Role[]>('/registry/roles', signal);

export const listApplications = (api: Api, signal: AbortSignal) => api.get<Application[]>('/registry/applications', signal);

/** Where a role is held, as people see it: the platform, a compartment when there are several, else what the one compartment holds. */
export type Place = 'platform' | 'compartment' | 'application' | 'applications';

/** What stands for the compartment: its name when there are several, else the application, or the applications. */
export function placeOf(roles: Pick<Role, 'application'>[], manyCompartments: boolean): Place {
  if (manyCompartments) {
    return 'compartment';
  }
  return new Set(roles.map(({ application }) => application).filter((code) => code !== null && code !== BASE)).size > 1 ? 'applications' : 'application';
}

/** What people call an application, in their language, else in English; its code for who may not read its names. */
export function nameOfApplication(code: string, applications: Application[], language: string): string {
  const names = applications.find(({ application }) => application === code)?.names ?? {};
  return names[language] ?? names['en'] ?? Object.values(names)[0] ?? code;
}

/** What people call each role. Two applications may each have a clerk: those are told apart by their application. */
export function titlesOf(roles: Role[], nameOf: (application: string) => string, owner: string): Map<string, string> {
  const shared = (role: Role) => roles.some((other) => other !== role && other.name !== OWNER && other.displayName === role.displayName);
  return new Map(roles.map((role) => {
    if (role.name === OWNER) {
      return [role.name, owner];
    }
    return [role.name, shared(role) ? `${role.displayName} (${role.application === null ? role.name : nameOf(role.application)})` : role.displayName];
  }));
}

/** Grouped by application: the base first, the others by their name, what belongs to none last. */
export function byApplication<T extends { application: string | null }>(items: T[], nameOf: (application: string) => string): { application: string | null; items: T[] }[] {
  const place = (application: string | null) => (application === BASE ? 0 : application === null ? 2 : 1);
  return [...new Set(items.map(({ application }) => application))]
    .sort((a, b) => place(a) - place(b) || nameOf(a ?? '').localeCompare(nameOf(b ?? '')))
    .map((application) => ({ application, items: items.filter((item) => item.application === application) }));
}

/** The roles of the platform that who holds these may give. */
export function givenBy(held: string[], roles: Role[]): Role[] {
  const lists = roles.filter(({ name }) => held.includes(name)).map(({ assignable }) => assignable);
  return roles.filter(({ name, scope }) => scope === 'platform' && lists.some((list) => list.platform || list.roles.includes(name)));
}

/** What a definition changes in a role, application by application; everything is added to a role that does not exist. */
export function changesIn(proposed: Permission[], current: Permission[], nameOf: (application: string) => string) {
  const has = (list: Permission[], one: Permission) => list.some(({ application, operation }) => application === one.application && operation === one.operation);
  const names = (list: Permission[]) => list.map(({ operation }) => operation).sort();
  return byApplication([...proposed, ...current.filter((one) => !has(proposed, one))], nameOf).map(({ application, items }) => ({
    application: application ?? '',
    added: names(items.filter((one) => !has(current, one))),
    removed: names(items.filter((one) => !has(proposed, one))),
    kept: names(items.filter((one) => has(current, one) && has(proposed, one))),
  }));
}

export const sameAssignable = (a: Assignable, b: Assignable) =>
  a.compartment === b.compartment && a.platform === b.platform && a.roles.toSorted().join() === b.roles.toSorted().join();
