import { Button, Spinner, Text, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { PersonMail24Regular } from '@fluentui/react-icons';
import { useState, type ReactNode } from 'react';
import { readPlatformRoles } from './accounts';
import { useAdministration } from './administration';
import { Confirm, type Question } from './Confirm';
import { HandedLink } from './HandedLink';
import { collectToken, inviteOperator, listInvitations, withdrawInvitation } from './invitation';
import { NewInvitation } from './NewInvitation';
import { Notice } from './Notice';
import { listActs, namesOf } from './pendingActs';
import { isOpen, isToCollect, type Request } from './request';
import { readRoleNames } from './roleNames';
import { givenBy } from './roles';
import { Said } from './Said';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  root: { boxSizing: 'border-box', width: '100%', maxWidth: '760px', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  muted: { color: tokens.colorNeutralForeground2 },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  invitation: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    overflowWrap: 'anywhere',
  },
});

/** Who is invited to administer, from the request to the acceptance: asked for, agreed to with its link to hand over, sent. */
export function Invitations() {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights, subject } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);
  const [inviting, setInviting] = useState(false);
  const [collecting, setCollecting] = useState<Request | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [done, setDone] = useState('');

  const invitations = useLoad('invitations', async (signal) => {
    const [issued, acts, known, own] = await Promise.all([
      listInvitations(api, signal),
      listActs(api, signal),
      readRoleNames({ api, rights }, texts, signal),
      readPlatformRoles(api, subject, signal),
    ]);
    const now = new Date();
    const invited = acts.filter((act) => act.invitation !== null);
    const [ready, awaited] = [invited.filter((act) => isToCollect(act, now)), invited.filter((act) => isOpen(act, now))];
    const offered = known.offeredAmong(givenBy(own.roles, known.roles));
    const people = [...issued.map(({ issuedBy }) => issuedBy), ...[...ready, ...awaited].map(({ proposedBy }) => proposedBy)];
    return { issued, ready, awaited, offered, titleOf: known.titleOf, names: may('users.read') ? await namesOf(api, people, signal) : new Map<string, string>() };
  });

  let content;
  if (invitations.error) {
    content = (
      <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={invitations.error.message}>
        <Button appearance="primary" onClick={invitations.again}>{texts.retry}</Button>
      </Notice>
    );
  } else if (!invitations.data) {
    content = <Spinner label={texts.loading} />;
  } else {
    const { issued, ready, awaited, offered, titleOf, names } = invitations.data;
    const who = (actor: string) => (actor === subject ? null : names.get(actor) ?? actor);
    const mayGive = (roles: string[]) => roles.every((role) => offered.some((group) => group.roles.some(({ name }) => name === role)));
    const line = (key: string, email: string, roles: string[], state: string, action?: ReactNode) => (
      <li key={key} className={styles.invitation}>
        <Text weight="semibold">{email}</Text>
        <Text>{roles.map(titleOf).join(', ')}</Text>
        <Text className={styles.muted}>{state}</Text>
        {action && <div>{action}</div>}
      </li>
    );
    const withdraw = (id: string, email: string) =>
      setQuestion({
        title: texts.withdrawInvitationTitle(email),
        body: texts.withdrawInvitationBody,
        action: texts.remove,
        act: async () => {
          await withdrawInvitation(api, id);
          setDone(texts.invitationWithdrawn);
          invitations.again();
        },
      });
    content = (
      <>
        {may('operators.grant') && offered.length > 0 && (
          <div>
            <Button appearance="primary" size="large" icon={<PersonMail24Regular />} onClick={() => setInviting(true)}>{texts.invite}</Button>
          </div>
        )}
        {issued.length + ready.length + awaited.length === 0 ? (
          <Text>{texts.noInvitation}</Text>
        ) : (
          <ul className={styles.list}>
            {ready.map((act) => {
              const author = who(act.proposedBy);
              return line(act.actId, act.invitation?.email ?? '', act.invitation?.roles ?? [], texts.linkReady(author, texts.dateTime(act.expiresAt)),
                author === null && may('operators.grant') && <Button appearance="primary" size="large" onClick={() => setCollecting(act)}>{texts.getLink}</Button>);
            })}
            {awaited.map((act) => line(act.actId, act.invitation?.email ?? '', act.invitation?.roles ?? [],
              `${texts.requestedBy(who(act.proposedBy), texts.dateTime(act.proposedAt), texts.dateTime(act.expiresAt))} ${texts.invitationAwaited}`))}
            {issued.map(({ invitationId, email, roles, delivery, issuedAt, issuedBy, expiresAt }) => line(invitationId, email, roles,
              texts.invitationIssued(delivery, who(issuedBy), texts.dateTime(issuedAt), texts.dateTime(expiresAt)),
              may('operators.revoke') && (issuedBy === subject || mayGive(roles)) && (
                <Button size="large" aria-label={texts.withdrawInvitationOf(email)} onClick={() => withdraw(invitationId, email)}>{texts.withdrawInvitation}</Button>
              )))}
          </ul>
        )}
        {inviting && (
          <NewInvitation
            title={texts.inviteTitle}
            body={texts.inviteBody}
            deliveryHints={texts.deliveryHints}
            offered={offered}
            rolesRequired
            onClose={() => setInviting(false)}
            ask={async ({ email, roles, delivery }) => {
              await inviteOperator(api, { email, roles, delivery });
              setInviting(false);
              setDone(texts.invitationAsked(email));
              invitations.again();
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className={styles.root}>
      <Title2 as="h1">{texts.invitations}</Title2>
      <Text className={styles.muted}>{texts.invitationsBody}</Text>
      <div role="status">{done && !invitations.loading && <Said intent="success" title={done} />}</div>
      {content}
      {/* Beside the list, which is read again once the link is collected: the dialog holds it, shown this once. */}
      {collecting && (
        <HandedLink
          email={collecting.invitation?.email ?? ''}
          collect={async () => {
            const token = await collectToken(api, collecting.actId);
            setDone('');
            invitations.again();
            return token;
          }}
          onClose={() => setCollecting(null)}
        />
      )}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </div>
  );
}
