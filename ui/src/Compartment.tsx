import { Button, Field, Input, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Spinner, Text, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowLeft24Regular, ChevronDown24Regular, PersonAdd24Regular, PersonMail24Regular } from '@fluentui/react-icons';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { CompartmentBadge } from './CompartmentBadge';
import { CompartmentInvitations } from './CompartmentInvitations';
import {
  changeState,
  designateOwner,
  gesturesOnCompartment,
  inviteMember,
  listMembers,
  readCompartment,
  readInvitations,
  renameCompartment,
  replaceOwner,
  type Compartment as Read,
  type CompartmentGesture,
  type Member as Listed,
  type User,
} from './registry';
import { Confirm, type Question } from './Confirm';
import { Form } from './Form';
import { HandedLink } from './HandedLink';
import { isWaiting } from './invitation';
import { Listing, type Column } from './Listing';
import { Member } from './Member';
import { NewInvitation } from './NewInvitation';
import { NewMember } from './NewMember';
import { Notice } from './Notice';
import { listRequests, namesOf } from './pendingActs';
import { PersonPicker } from './PersonPicker';
import { readRoleNames } from './roleNames';
import { Said } from './Said';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  heading: { width: '100%', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, outlineStyle: 'none' },
  line: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`, overflowWrap: 'anywhere' },
  back: { alignSelf: 'flex-start', marginLeft: `calc(-1 * ${tokens.spacingHorizontalM})` },
  facts: { display: 'flex', flexWrap: 'wrap', gap: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalXL}`, margin: 0 },
  fact: { display: 'flex', gap: tokens.spacingHorizontalS },
  label: { color: tokens.colorNeutralForeground3 },
  value: { margin: 0, overflowWrap: 'anywhere' },
  choice: { minHeight: '40px', alignItems: 'center' },
  said: { ':empty': { display: 'none' } },
  alone: { padding: tokens.spacingHorizontalXL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  email: { width: '35%' },
});

type Open = 'member' | 'invitation' | 'invitations' | 'rename' | 'designate' | 'replace' | 'terminate';

/** A compartment: what it is, what may be done to it, and its members, a page at a time. */
export function Compartment({ name, member }: { name: string; member: string }) {
  const styles = useStyles();
  const texts = useTexts();
  const navigate = useNavigate();
  const location = useLocation();
  const { api, rights } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);
  // The list this was opened from, as it was then; the address alone is not enough to know it.
  const [from] = useState(() => (location.state as { from?: string } | null)?.from ?? '');
  const [open, setOpen] = useState<Open | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [handed, setHanded] = useState<{ email: string; token: string } | null>(null);
  const [done, setDone] = useState('');
  const [version, setVersion] = useState(0);

  const read = useLoad(`${name} ${version}`, async (signal) => {
    const compartment = await readCompartment(api, name, signal);
    const [known, invitations, requests] = await Promise.all([
      readRoleNames({ api, rights }, texts, signal),
      may('memberships.read') ? readInvitations(api, name, signal) : [],
      may('operators.read') ? listRequests(api, signal) : [],
    ]);
    const replacing = requests.find((request) => request.kind === 'ownership_rescue' && request.compartment === name)?.subject ?? null;
    const names = may('users.read') ? await namesOf(api, [compartment.owner ?? '', replacing ?? ''], signal) : new Map<string, string>();
    const now = new Date();
    return { compartment, known, invitations: invitations.filter((invitation) => isWaiting(invitation, now)), replacing, nameOf: (subject: string) => names.get(subject) ?? subject };
  });

  // Opened from the list, which is gone with what had the focus.
  const heading = useRef<HTMLDivElement>(null);
  const ready = read.data !== undefined;
  useEffect(() => {
    if (ready && document.activeElement === document.body) {
      heading.current?.focus();
    }
  }, [ready]);

  const back = <Button appearance="subtle" size="large" className={styles.back} icon={<ArrowLeft24Regular />} onClick={() => void navigate({ pathname: '/compartments', search: from })}>{texts.compartments}</Button>;
  if (!read.data) {
    return (
      <div className={styles.alone}>
        {!read.error ? (
          <Spinner label={texts.loading} />
        ) : read.error instanceof ApiError && [400, 404].includes(read.error.status) ? (
          <Notice title={texts.compartmentNotFoundTitle} body={texts.compartmentNotFoundBody}>{back}</Notice>
        ) : (
          <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={read.error.message}>
            <Button appearance="primary" onClick={read.again}>{texts.retry}</Button>
            {back}
          </Notice>
        )}
      </div>
    );
  }

  const { compartment, known, invitations, replacing, nameOf } = read.data;
  const { displayName, status, owner } = compartment;
  const ended = status === 'terminated';
  const close = () => setOpen(null);
  const said = (what: string) => {
    setOpen(null);
    setDone(what);
    setVersion((count) => count + 1);
  };
  const begin = (gesture: CompartmentGesture) => {
    setDone('');
    if (gesture !== 'suspend' && gesture !== 'resume') {
      setOpen(gesture);
      return;
    }
    const { title, body, action, done: what } = texts.compartmentGestures[gesture];
    setQuestion({
      title: title(displayName), body, action,
      act: async () => {
        await changeState(api, name, gesture);
        said(what);
      },
    });
  };
  const gestures = gesturesOnCompartment(compartment, rights.allowed).filter((gesture) => gesture !== 'replace' || replacing === null);
  const rolesOf = ({ roles }: Listed) => roles.map(known.titleOf).join(', ') || texts.noRole;
  const columns: Column<Listed>[] = [
    { title: texts.email, value: ({ email }) => email, className: styles.email },
    { title: texts.roles, value: rolesOf },
    { title: texts.memberSince, value: ({ grantedAt }) => texts.dateTime(grantedAt), from: 900 },
  ];

  const top = (
    <div ref={heading} tabIndex={-1} className={styles.heading}>
      {back}
      <div className={styles.line}>
        <Title2 as="h1">{displayName}</Title2>
        <CompartmentBadge state={status} />
        {gestures.length > 0 && (
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button size="large" icon={<ChevronDown24Regular />} iconPosition="after">{texts.actions}</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {gestures.map((gesture) => <MenuItem key={gesture} className={styles.choice} onClick={() => begin(gesture)}>{texts.compartmentGestures[gesture].name}</MenuItem>)}
              </MenuList>
            </MenuPopover>
          </Menu>
        )}
      </div>
      <dl className={styles.facts}>
        {[[texts.code, name], [texts.owner, owner === null ? texts.noOwner : nameOf(owner)]].map(([label, value]) => (
          <div key={label} className={styles.fact}>
            <dt className={styles.label}>{label}</dt>
            <dd className={styles.value}>{value}</dd>
          </div>
        ))}
      </dl>
      {replacing && !ended && <Text>{texts.ownerAwaited(nameOf(replacing))}</Text>}
      <div role="status" className={styles.said}>{done && !read.loading && <Said intent="success" title={done} />}</div>
    </div>
  );

  const dialogs = (
    <>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
      {open === 'rename' && <Rename compartment={compartment} onClose={close} onDone={() => said(texts.compartmentGestures.rename.done)} />}
      {open === 'terminate' && <Terminate compartment={compartment} onClose={close} onDone={() => said(texts.compartmentGestures.terminate.done)} />}
      {(open === 'designate' || open === 'replace') && <Owner compartment={compartment} gesture={open} onClose={close} onDone={() => said(texts.compartmentGestures[open].done)} />}
      {open === 'member' && <NewMember compartment={compartment} offered={known.offered('compartment')} onClose={close} onDone={(person) => said(texts.memberAdded(person))} />}
      {open === 'invitations' && (
        <CompartmentInvitations invitations={invitations} titleOf={known.titleOf} onClose={close} onDone={() => said(texts.invitationWithdrawn)} />
      )}
      {open === 'invitation' && (
        <NewInvitation
          title={texts.inviteToTitle(displayName)}
          body={texts.inviteToBody}
          deliveryHints={texts.memberDeliveryHints}
          offered={may('memberships.grant') ? known.offered('compartment') : []}
          rolesRequired={false}
          mayOwn={owner === null && may('ownership.designate')}
          onClose={close}
          ask={async (asked) => {
            const token = await inviteMember(api, name, asked);
            said(token ? '' : texts.invitationSent(asked.email));
            if (token) {
              setHanded({ email: asked.email, token });
            }
          }}
        />
      )}
      {handed && <HandedLink {...handed} onClose={() => setHanded(null)} />}
    </>
  );

  if (ended || !may('memberships.read')) {
    return <div className={styles.alone}>{top}{ended && <Text>{texts.compartmentEnded}</Text>}{dialogs}</div>;
  }
  return (
    <>
      <Listing
        label={texts.members}
        heading={top}
        tallHeading
        path={`/compartments/${name}`}
        open={member}
        searchLabel={texts.searchMembers}
        read={(wanted, signal) => listMembers(api, name, wanted, signal)}
        version={version}
        identify={({ subject, displayName }) => ({ id: subject, name: displayName })}
        columns={columns}
        card={(listed) => ({ detail: `${listed.email} · ${rolesOf(listed)}` })}
        count={texts.memberCount}
        nothing={{ title: texts.nobodyTitle, body: texts.noMemberBody }}
        actions={() => (
          <>
            {may('memberships.add') && may('directory.read') && <Button size="large" icon={<PersonAdd24Regular />} onClick={() => { setDone(''); setOpen('member'); }}>{texts.add}</Button>}
            {may('invitations.send') && status === 'active' && <Button size="large" icon={<PersonMail24Regular />} onClick={() => { setDone(''); setOpen('invitation'); }}>{texts.invite}</Button>}
            {invitations.length > 0 && <Button size="large" onClick={() => { setDone(''); setOpen('invitations'); }}>{texts.invitationCount(invitations.length)}</Button>}
          </>
        )}
        recordLabel={texts.member}
        record={(subject, onChanged) => (
          <Member compartment={compartment} subject={subject} known={known} onChanged={() => { setDone(''); onChanged(); }} onRemoved={(person) => { void navigate({ pathname: `/compartments/${name}`, search: location.search }); said(texts.memberRemoved(person)); }} />
        )}
      />
      {dialogs}
    </>
  );
}

type GestureProps = { compartment: Read; onClose: () => void; onDone: () => void };

function Rename({ compartment, onClose, onDone }: GestureProps) {
  const texts = useTexts();
  const { api } = useAdministration();
  const [displayName, setDisplayName] = useState(compartment.displayName);
  const { title, body, action } = texts.compartmentGestures.rename;
  return (
    <Form
      title={title(compartment.displayName)}
      action={action}
      complete={displayName.trim() !== '' && displayName.trim() !== compartment.displayName}
      submit={async () => {
        await renameCompartment(api, compartment.compartment, displayName.trim());
        onDone();
      }}
      onClose={onClose}
    >
      {(running) => (
        <>
          {body}
          <Field label={texts.name} required>
            <Input size="large" value={displayName} maxLength={200} readOnly={running} onChange={(_, { value }) => setDisplayName(value)} />
          </Field>
        </>
      )}
    </Form>
  );
}

/** Closed for good: its name is typed, so that it is not another one. */
function Terminate({ compartment, onClose, onDone }: GestureProps) {
  const texts = useTexts();
  const { api } = useAdministration();
  const [typed, setTyped] = useState('');
  const { title, body, action } = texts.compartmentGestures.terminate;
  return (
    <Form
      title={title(compartment.displayName)}
      action={action}
      complete={typed.trim() === compartment.displayName.trim()}
      submit={async () => {
        await changeState(api, compartment.compartment, 'terminate');
        onDone();
      }}
      onClose={onClose}
    >
      {(running) => (
        <>
          {body}
          <Field label={texts.typeName(compartment.displayName)} required>
            <Input size="large" value={typed} spellCheck={false} readOnly={running} onChange={(_, { value }) => setTyped(value)} />
          </Field>
        </>
      )}
    </Form>
  );
}

function Owner({ compartment, gesture, onClose, onDone }: GestureProps & { gesture: 'designate' | 'replace' }) {
  const texts = useTexts();
  const { api } = useAdministration();
  const [chosen, setChosen] = useState<User | null>(null);
  const { title, body, action } = texts.compartmentGestures[gesture];
  return (
    <Form
      title={title(compartment.displayName)}
      action={action}
      complete={chosen !== null}
      submit={async () => {
        if (chosen) {
          await (gesture === 'designate' ? designateOwner : replaceOwner)(api, compartment.compartment, chosen.subject);
          onDone();
        }
      }}
      onClose={onClose}
    >
      {(running) => (
        <>
          {body}
          <PersonPicker label={texts.newOwner} required running={running} chosen={chosen} onChosen={setChosen} except={compartment.owner} />
        </>
      )}
    </Form>
  );
}
