import { Button, Menu, MenuGroup, MenuGroupHeader, MenuItem, MenuList, MenuPopover, MenuTrigger, Spinner, Subtitle2, Text, makeStyles, tokens } from '@fluentui/react-components';
import { Add24Regular, Dismiss20Regular } from '@fluentui/react-icons';
import type { ReactNode } from 'react';
import {
  givePlatformRole,
  giveRole,
  readMemberships,
  readOnlyCompartment,
  readPlatformRoles,
  subjectOf,
  takePlatformRole,
  takeRole,
} from './accounts';
import { useAdministration } from './administration';
import type { Question } from './Confirm';
import { listRequests } from './pendingActs';
import { readRoleNames } from './roleNames';
import { OWNER, byApplication } from './roles';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  place: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  label: { color: tokens.colorNeutralForeground3 },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column' },
  role: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, minHeight: '32px', overflowWrap: 'anywhere' },
  choice: { minHeight: '40px', alignItems: 'center' },
  take: { flexShrink: 0, width: '40px', height: '40px', minWidth: '40px' },
});

type RolesProps = {
  id: string;
  name: string;
  version: number;
  /** Nobody changes their own roles. */
  own: boolean;
  ask: (question: Omit<Question, 'act'>, act: () => Promise<string>) => void;
};

type Named = { name: string; title: string };

/** The roles that may be given, by application; `name` is absent when there is one application only. */
type Offered = { name?: string; roles: Named[] };

/** The roles a person holds, on the platform and in the application, given and taken back by who may. */
export function PersonRoles({ id, name, version, own, ask }: RolesProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);

  // Each part for who may read it: without the definitions of the roles, their names stand for their titles.
  const roles = useLoad(`${id} ${version}`, async (signal) => {
    const [platform, memberships, known, requests, only] = await Promise.all([
      may('operators.read') ? readPlatformRoles(api, id, signal) : null,
      may('memberships.read') ? readMemberships(api, id, signal) : null,
      readRoleNames({ api, rights }, texts, signal),
      may('operators.read') ? listRequests(api, signal) : [],
      !rights.manyCompartments && may('compartments.read') ? readOnlyCompartment(api, signal) : null,
    ]);
    const titled = (names: string[]): Named[] => names.map((role) => ({ name: role, title: known.titleOf(role) }));
    const awaited = requests.filter((request) => request.kind === 'platform_role' && request.subject === subjectOf(id)).map((request) => request.role ?? '');
    const offered = (scope: 'platform' | 'compartment', held: string[]): Offered[] => {
      const groups = byApplication(known.roles.filter((role) => role.scope === scope && role.name !== OWNER && !held.includes(role.name)), known.applicationName);
      return groups.map(({ application, items }) => ({
        ...(groups.length > 1 && { name: application === null ? texts.otherRoles : known.applicationName(application) }),
        roles: titled(items.map((role) => role.name)),
      }));
    };
    // With one compartment, the person who is not in it yet joins it with their first role.
    const places = memberships?.map((membership) => ({ ...membership, member: true })) ?? null;
    if (places?.length === 0 && only) {
      places.push({ compartment: only, roles: [], member: false });
    }
    return {
      inApplication: known.place === 'applications' ? texts.inApplications : texts.inApplication,
      platform: platform && { held: titled(platform.roles), awaited: titled(awaited), offered: offered('platform', [...platform.roles, ...awaited]) },
      places: places?.map((place) => ({ ...place, held: titled(place.roles), offered: offered('compartment', place.roles) })) ?? null,
    };
  });

  if (roles.error || !roles.data) {
    return (
      <section className={styles.section}>
        <Subtitle2 as="h3">{texts.roles}</Subtitle2>
        {roles.error ? (
          <>
            <Text>{texts.rolesNotRead}</Text>
            <div><Button size="large" onClick={roles.again}>{texts.retry}</Button></div>
          </>
        ) : (
          <Spinner size="tiny" label={texts.loading} />
        )}
      </section>
    );
  }

  const { platform, places, inApplication } = roles.data;
  const taking = (role: Named, act: () => Promise<void>) =>
    ask({ title: texts.takeRoleTitle(role.title, name), body: texts.takeRoleBody, action: texts.remove }, async () => {
      await act();
      return texts.roleTaken(role.title);
    });
  return (
    <section className={styles.section}>
      <Subtitle2 as="h3">{texts.roles}</Subtitle2>
      {platform && (
        <RolesIn
          place={texts.onPlatform}
          held={platform.held}
          awaited={platform.awaited}
          offered={!own && may('operators.grant') ? platform.offered : []}
          onGiven={(role) =>
            ask({ title: texts.giveRoleTitle(role.title, name), body: texts.givePlatformRoleBody, action: texts.giveRole }, async () =>
              (await givePlatformRole(api, id, role.name)) ? texts.roleProposed(role.title) : texts.roleGiven(role.title))
          }
          onTaken={!own && may('operators.revoke') ? (role) => taking(role, () => takePlatformRole(api, id, role.name)) : undefined}
        />
      )}
      {/* With one compartment, nothing speaks of compartments. */}
      {places?.length === 0 && !rights.manyCompartments && <RolesIn place={inApplication} held={[]} />}
      {places?.map((place) => (
        <RolesIn
          key={place.compartment}
          place={rights.manyCompartments ? place.compartment : inApplication}
          held={place.held}
          offered={!own && may('memberships.grant') && (place.member || may('memberships.add')) ? place.offered : []}
          onGiven={(role) =>
            ask({ title: texts.giveRoleTitle(role.title, name), body: texts.giveRoleBody, action: texts.giveRole }, async () => {
              await giveRole(api, id, role.name, place);
              return texts.roleGiven(role.title);
            })
          }
          onTaken={!own && may('memberships.revoke') ? (role) => taking(role, () => takeRole(api, id, role.name, place.compartment)) : undefined}
        />
      ))}
    </section>
  );
}

type RolesInProps = { place: string; held: Named[]; awaited?: Named[]; offered?: Offered[]; onGiven?: (role: Named) => void; onTaken?: ((role: Named) => void) | undefined };

function RolesIn({ place, held, awaited = [], offered = [], onGiven, onTaken }: RolesInProps) {
  const styles = useStyles();
  const texts = useTexts();
  const line = (role: Named, more?: ReactNode) => <li key={role.name} className={styles.role}>{more}</li>;
  return (
    <div className={styles.place}>
      <Text className={styles.label}>{place}</Text>
      {held.length + awaited.length === 0 ? (
        <Text>{texts.noRole}</Text>
      ) : (
        <ul className={styles.list} aria-label={place}>
          {held.map((role) => line(role, (
            <>
              <Text>{role.title}</Text>
              {onTaken && role.name !== OWNER && (
                <Button appearance="subtle" className={styles.take} icon={<Dismiss20Regular />} aria-label={texts.takeRole(role.title)} onClick={() => onTaken(role)} />
              )}
            </>
          )))}
          {awaited.map((role) => line(role, <Text className={styles.label}>{texts.roleAwaited(role.title)}</Text>))}
        </ul>
      )}
      {offered.length > 0 && onGiven && (
        <div>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button size="large" icon={<Add24Regular />} aria-label={`${texts.giveARole}, ${place}`}>{texts.giveARole}</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {offered.map(({ name, roles }) => (
                  <MenuGroup key={name ?? ''}>
                    {name && <MenuGroupHeader>{name}</MenuGroupHeader>}
                    {roles.map((role) => <MenuItem key={role.name} className={styles.choice} onClick={() => onGiven(role)}>{role.title}</MenuItem>)}
                  </MenuGroup>
                ))}
              </MenuList>
            </MenuPopover>
          </Menu>
        </div>
      )}
    </div>
  );
}
