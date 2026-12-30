import { Avatar, Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Spinner, Subtitle2, Text, Title3, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ArrowLeft24Regular, ChevronDown24Regular, Dismiss24Regular } from '@fluentui/react-icons';
import { useState, type ReactNode, type Ref } from 'react';
import { AccountBadge } from './AccountBadge';
import { doTo, gesturesOn, readAccount, subjectOf, type Account, type Gesture } from './accounts';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { Confirm, type Question } from './Confirm';
import { Notice } from './Notice';
import { PersonRoles } from './PersonRoles';
import { PersonSessions } from './PersonSessions';
import { Said } from './Said';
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
  choice: { minHeight: '40px', alignItems: 'center' },
  // Nothing to say takes no room.
  said: { ':empty': { display: 'none' } },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  facts: { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`, margin: 0 },
  fact: { display: 'contents' },
  label: { color: tokens.colorNeutralForeground3 },
  value: { margin: 0, overflowWrap: 'anywhere' },
});

type PersonProps = { id: string; alone: boolean; onClose: () => void; onChanged: () => void; className: string; ref: Ref<HTMLElement> };

/** The record of one person: their account, the roles they hold and where they are signed in, with what may be done to each. */
export function Person({ id, alone, onClose, onChanged, className, ref }: PersonProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights, subject } = useAdministration();
  const own = subjectOf(id) === subject;
  const [question, setQuestion] = useState<Question | null>(null);
  const [done, setDone] = useState('');
  // Counts what was done: each part reads itself again.
  const [version, setVersion] = useState(0);
  const account = useLoad(id, (signal) => readAccount(api, id, signal));
  const mayReadRoles = ['operators.read', 'memberships.read'].some((operation) => rights.allowed.includes(operation));

  const ask = (asked: Omit<Question, 'act'>, act: () => Promise<string>) => {
    setDone('');
    setQuestion({
      ...asked,
      act: async () => {
        setDone(await act());
        setVersion((count) => count + 1);
        account.again();
        onChanged();
      },
    });
  };

  let content: ReactNode;
  if (account.data) {
    const { displayName } = account.data;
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
        <div role="status" className={styles.said}>{done && <Said intent="success" title={done} />}</div>
        {own ? (
          <Text className={styles.label}>{texts.ownAccount}</Text>
        ) : (
          <Gestures
            account={account.data}
            onChosen={(gesture) => {
              const { title, body, action, done: said } = texts.gestures[gesture];
              ask({ title: title(displayName), body, action }, async () => {
                await doTo(api, id, gesture);
                return said;
              });
            }}
          />
        )}
        <AccountFacts account={account.data} />
        {mayReadRoles && <PersonRoles id={id} name={displayName} version={version} own={own} ask={ask} />}
        {rights.allowed.includes('tokens.read') && <PersonSessions id={id} version={version} />}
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
        // Not the Escape of a menu or a dialog opened from here, which React hands over too.
        if (event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) {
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
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </section>
  );
}

function Gestures({ account, onChosen }: { account: Account; onChosen: (gesture: Gesture) => void }) {
  const styles = useStyles();
  const texts = useTexts();
  const { rights } = useAdministration();
  const [now] = useState(() => new Date());
  const gestures = gesturesOn(account, rights.allowed, now);
  if (gestures.length === 0) {
    return null;
  }
  return (
    <div>
      <Menu>
        <MenuTrigger disableButtonEnhancement>
          <Button size="large" icon={<ChevronDown24Regular />} iconPosition="after">{texts.actions}</Button>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {gestures.map((gesture) => <MenuItem key={gesture} className={styles.choice} onClick={() => onChosen(gesture)}>{texts.gestures[gesture].name}</MenuItem>)}
          </MenuList>
        </MenuPopover>
      </Menu>
    </div>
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
