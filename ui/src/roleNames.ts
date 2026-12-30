import type { Administration } from './administration';
import { listApplications, listRoles, nameOfApplication, placeOf, titlesOf } from './roles';
import type { Texts } from './texts';

/**
 * The roles and the applications by the names people know, for a screen that speaks of them: what the caller may not read stays
 * under its name in the registry.
 */
export async function readRoleNames({ api, rights }: Pick<Administration, 'api' | 'rights'>, texts: Texts, signal: AbortSignal) {
  const may = (operation: string) => rights.allowed.includes(operation);
  const [roles, applications] = await Promise.all([may('roles.read') ? listRoles(api, signal) : [], may('catalog.read') ? listApplications(api, signal) : []]);
  const applicationName = (code: string) => nameOfApplication(code, applications, texts.language);
  const titles = titlesOf(roles, applicationName, texts.owner);
  return { roles, place: placeOf(roles, rights.manyCompartments), applicationName, titleOf: (role: string) => titles.get(role) ?? role };
}
