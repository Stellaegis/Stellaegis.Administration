import { Avatar, Button, Spinner, Subtitle2, Text, Title3, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ArrowLeft24Regular, Dismiss24Regular } from '@fluentui/react-icons';
import type { ReactNode, Ref } from 'react';
import { AccountBadge } from './AccountBadge';
import { listRoles, readAccount, readMemberships, readPlatformRoles, type Account } from './accounts';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { Notice } from './Notice';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  root: { boxSizing: 'border-box', overflowY: 'auto', backgroundColor: tokens.colorNeutralBackground1, padding: tokens.spacingHorizontalL, outlineStyle: 'none' },
  bar: { display: 'flex', justifyContent: 'flex-end' },
  barAlone: { justifyContent: 'flex-start' },
  sections: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXL },
  person: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM },
  who: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, overflowWrap: 'anywhere' },
  state: { alignSelf: 'flex-start' },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  facts: { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`, margin: 0 },
  fact: { display: 'contents' },
  label: { color: tokens.colorNeutralForeground3 },
  value: { margin: 0, overflowWrap: 'anywhere' },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
});

type PersonProps = { id: string; alone: boolean; onClose: () => void; className: string; ref: Ref<HTMLElement> };

/** The record of one person: their account, then the roles they hold, for who may read them. */
export function Person({ id, alone, onClose, className, ref }: PersonProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const account = useLoad(id, (signal) => readAccount(api, id, signal));
  const mayReadRoles = ['operators.read', 'memberships.read'].some((operation) => rights.allowed.includes(operation));

  let content: ReactNode;
  if (account.data) {
    content = (
      <div className={styles.sections}>
        <div className={styles.person}>
          <Avatar name={account.data.displayName} size={56} color="brand" aria-hidden />
          <div className={styles.who}>
            <Title3 as="h2">{account.data.displayName}</Title3>
            <Text>{account.data.email}</Text>
            <span className={styles.state}><AccountBadge account={account.data} /></span>
          </div>
        </div>
        <AccountFacts account={account.data} />
        {mayReadRoles && <Roles id={id} />}
      </div>
    );
  } else if (account.error instanceof ApiError && account.error.status === 404) {
    content = <Notice title={texts.personNotFoundTitle} body={texts.personNotFoundBody} />;
  } else if (account.error) {
    content = (
      <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={account.error.message}>
        <Button appearance="primary" onClick={account.again}>{texts.retry}</Button>
      </Notice>
    );
  } else {
    content = <Spinner label={texts.loading} />;
  }

  return (
    <section
      ref={ref}
      tabIndex={-1}
      className={mergeClasses(styles.root, className)}
      aria-label={account.data?.displayName ?? texts.person}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onClose();
        }
      }}
    >
      <div className={mergeClasses(styles.bar, alone && styles.barAlone)}>
        {alone ? (
          <Button appearance="subtle" size="large" icon={<ArrowLeft24Regular />} onClick={onClose}>{texts.people}</Button>
        ) : (
          <Button appearance="subtle" size="large" icon={<Dismiss24Regular />} aria-label={texts.close} onClick={onClose} />
        )}
      </div>
      {content}
    </section>
  );
}

function AccountFacts({ account }: { account: Account }) {
  const styles = useStyles();
  const texts = useTexts();
  const facts: [label: string, value: string][] = [
    [texts.lastSignIn, account.lastLogin ? texts.dateTime(account.lastLogin) : texts.never],
    [texts.secondFactor, account.mfaEnabled ? texts.enabled : texts.notEnabled],
    [texts.emailVerified, account.emailVerified ? texts.yes : texts.no],
    [texts.createdAt, texts.dateTime(account.createdAt)],
  ];
  if (account.failedLoginCount > 0) {
    facts.splice(1, 0, [texts.failedSignIns, String(account.failedLoginCount)]);
  }
  return (
    <section className={styles.section}>
      <Subtitle2 as="h3">{texts.account}</Subtitle2>
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label} className={styles.fact}>
            <dt className={styles.label}>{label}</dt>
            <dd className={styles.value}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Roles({ id }: { id: string }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);

  // Each part for who may read it: without the definitions of the roles, their names stand for their titles.
  const roles = useLoad(id, async (signal) => {
    const [platform, memberships, definitions] = await Promise.all([
      may('operators.read') ? readPlatformRoles(api, id, signal) : null,
      may('memberships.read') ? readMemberships(api, id, signal) : null,
      may('roles.read') ? listRoles(api, signal) : [],
    ]);
    const titles = new Map(definitions.map((role) => [role.name, role.displayName]));
    const titled = (names: string[]) => names.map((name) => titles.get(name) ?? name);
    return {
      platform: platform && titled(platform.roles),
      memberships: memberships?.map(({ compartment, roles: names }) => ({ compartment, roles: titled(names) })) ?? null,
    };
  });

  let content: ReactNode;
  if (roles.error) {
    content = (
      <>
        <Text>{texts.rolesNotRead}</Text>
        <div><Button onClick={roles.again}>{texts.retry}</Button></div>
      </>
    );
  } else if (!roles.data) {
    content = <Spinner size="tiny" label={texts.loading} />;
  } else {
    const { platform, memberships } = roles.data;
    content = (
      <>
        {platform && <RolesIn place={texts.onPlatform} roles={platform} />}
        {/* With one compartment, nothing speaks of compartments. */}
        {memberships && !rights.manyCompartments && <RolesIn place={texts.inApplication} roles={memberships.flatMap((membership) => membership.roles)} />}
        {memberships && rights.manyCompartments && memberships.map((membership) => <RolesIn key={membership.compartment} place={membership.compartment} roles={membership.roles} />)}
      </>
    );
  }
  return (
    <section className={styles.section}>
      <Subtitle2 as="h3">{texts.roles}</Subtitle2>
      {content}
    </section>
  );
}

function RolesIn({ place, roles }: { place: string; roles: string[] }) {
  const styles = useStyles();
  const texts = useTexts();
  return (
    <div className={styles.facts}>
      <Text className={styles.label}>{place}</Text>
      {roles.length === 0 ? (
        <Text>{texts.noRole}</Text>
      ) : (
        <ul className={styles.list} aria-label={place}>
          {roles.map((role) => <li key={role}><Text>{role}</Text></li>)}
        </ul>
      )}
    </div>
  );
}
