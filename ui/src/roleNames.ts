import type { Administration } from './administration';
import { OWNER, byApplication, listApplications, listRoles, nameOfApplication, placeOf, titlesOf, type Role } from './roles';
import type { Texts } from './texts';

/** A role by its name and by what people call it. */
export type Named = { name: string; title: string };

/** The roles that may be given, by application; `name` is absent when there is one application only. */
export type Offered = { name?: string; roles: Named[] };

/**
 * The roles and the applications by the names people know, for a screen that speaks of them: what the caller may not read stays
 * under its name in the registry.
 */
export async function readRoleNames({ api, rights }: Pick<Administration, 'api' | 'rights'>, texts: Texts, signal: AbortSignal) {
  const may = (operation: string) => rights.allowed.includes(operation);
  const [roles, applications] = await Promise.all([may('roles.read') ? listRoles(api, signal) : [], may('catalog.read') ? listApplications(api, signal) : []]);
  const applicationName = (code: string) => nameOfApplication(code, applications, texts.language);
  const titles = titlesOf(roles, applicationName, texts.owner);
  const titleOf = (role: string) => titles.get(role) ?? role;
  const offeredAmong = (those: Role[]): Offered[] => {
    const groups = byApplication(those, applicationName);
    return groups.map(({ application, items }) => ({
      ...(groups.length > 1 && { name: application === null ? texts.otherRoles : applicationName(application) }),
      roles: items.map(({ name }) => ({ name, title: titleOf(name) })),
    }));
  };
  return {
    roles,
    place: placeOf(roles, rights.manyCompartments),
    applicationName,
    titleOf,
    offeredAmong,
    /** Those of a scope that are not held yet; the owner's goes with the ownership. */
    offered: (scope: Role['scope'], held: string[] = []) => offeredAmong(roles.filter((role) => role.scope === scope && role.name !== OWNER && !held.includes(role.name))),
  };
}

export type RoleNames = Awaited<ReturnType<typeof readRoleNames>>;
