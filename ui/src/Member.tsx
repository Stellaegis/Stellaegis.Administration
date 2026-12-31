import { Avatar, Button, Spinner, Subtitle2, Text, Title3, makeStyles, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { Link } from 'react-router';
import { giveRole, readMemberships, takeRole } from './accounts';
import { useAdministration } from './administration';
import { removeMember, type Compartment, type User } from './registry';
import { Confirm, type Question } from './Confirm';
import { Notice } from './Notice';
import { RolesIn } from './PersonRoles';
import type { Named, RoleNames } from './roleNames';
import { Said } from './Said';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  sections: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXL },
  person: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM },
  who: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, overflowWrap: 'anywhere' },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  muted: { color: tokens.colorNeutralForeground3 },
  link: { alignSelf: 'flex-start', color: tokens.colorBrandForegroundLink },
  said: { ':empty': { display: 'none' } },
});

type MemberProps = { compartment: Compartment; subject: string; known: RoleNames; onChanged: () => void; onRemoved: (person: string) => void };

/** The record of a member: the roles they hold in the compartment, given and taken back there. */
export function Member({ compartment, subject, known, onChanged, onRemoved }: MemberProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights, subject: self } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);
  const [question, setQuestion] = useState<Question | null>(null);
  const [done, setDone] = useState('');
  const place = compartment.compartment;
  const member = useLoad(`${place} ${subject}`, async (signal) => {
    const [memberships, user] = await Promise.all([
      readMemberships(api, subject, signal),
      may('directory.read') ? api.get<User>(`/registry/users/${encodeURIComponent(subject)}`, signal) : null,
    ]);
    return { user, roles: memberships.find((membership) => membership.compartment === place)?.roles ?? null };
  });

  if (!member.data) {
    return member.error ? (
      <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={member.error.message}>
        <Button appearance="primary" onClick={member.again}>{texts.retry}</Button>
      </Notice>
    ) : (
      <Spinner label={texts.loading} />
    );
  }
  const { user, roles } = member.data;
  if (roles === null) {
    return <Notice title={texts.memberNotFoundTitle} body={texts.memberNotFoundBody} />;
  }

  const name = user?.displayName ?? subject;
  const own = subject === self;
  const owns = subject === compartment.owner;
  const changes = !own && !owns;
  const ask = (asked: Omit<Question, 'act'>, act: () => Promise<string>) => {
    setDone('');
    setQuestion({
      ...asked,
      act: async () => {
        setDone(await act());
        member.again();
        onChanged();
      },
    });
  };
  const held: Named[] = roles.map((role) => ({ name: role, title: known.titleOf(role) }));
  return (
    <div className={styles.sections}>
      <div className={styles.person}>
        <Avatar name={name} size={56} color="brand" aria-hidden />
        <div className={styles.who}>
          <Title3 as="h2">{name}</Title3>
          {user && <Text>{user.email}</Text>}
          {user?.status === 'deactivated' && <Text className={styles.muted}>{texts.memberBlocked}</Text>}
          {may('users.read') && <Link className={styles.link} to={`/people/${subject.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')}`}>{texts.seeAccount}</Link>}
        </div>
      </div>
      <div role="status" className={styles.said}>{done && <Said intent="success" title={done} />}</div>
      {!changes && <Text className={styles.muted}>{owns ? texts.memberOwns : texts.memberIsSelf}</Text>}
      <section className={styles.section}>
        <Subtitle2 as="h3">{texts.roles}</Subtitle2>
        <RolesIn
          untitled
          place={compartment.displayName}
          held={held}
          offered={changes && may('memberships.grant') ? known.offered('compartment', roles) : []}
          onGiven={(role) =>
            ask({ title: texts.giveRoleTitle(role.title, name), body: texts.giveRoleBody, action: texts.giveRole }, async () => {
              await giveRole(api, subject, role.name, { compartment: place, member: true });
              return texts.roleGiven(role.title);
            })
          }
          onTaken={changes && may('memberships.revoke') ? (role) =>
            ask({ title: texts.takeRoleTitle(role.title, name), body: texts.takeRoleBody, action: texts.remove }, async () => {
              await takeRole(api, subject, role.name, place);
              return texts.roleTaken(role.title);
            }) : undefined}
        />
      </section>
      {changes && may('memberships.remove') && (
        <div>
          <Button
            size="large"
            onClick={() => setQuestion({
              title: texts.removeMemberTitle(name, compartment.displayName),
              body: texts.removeMemberBody,
              action: texts.remove,
              act: async () => {
                await removeMember(api, place, subject);
                onRemoved(name);
              },
            })}
          >
            {texts.removeMember}
          </Button>
        </div>
      )}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </div>
  );
}
