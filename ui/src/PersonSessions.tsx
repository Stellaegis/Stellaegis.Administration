import { Button, Spinner, Subtitle2, Text, makeStyles, tokens } from '@fluentui/react-components';
import { openApplications, readSessions } from './accounts';
import { useAdministration } from './administration';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  session: { display: 'flex', flexDirection: 'column', overflowWrap: 'anywhere' },
  since: { color: tokens.colorNeutralForeground3 },
});

/**
 * The applications a person has open. They close together, by the gesture on the account: one closed alone would
 * open again by itself, on the session the person still has with the issuer.
 */
export function PersonSessions({ id, version }: { id: string; version: number }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api } = useAdministration();
  const sessions = useLoad(`${id} ${version}`, (signal) => readSessions(api, id, signal));
  return (
    <section className={styles.section}>
      <Subtitle2 as="h3">{texts.sessions}</Subtitle2>
      {sessions.error ? (
        <>
          <Text>{texts.sessionsNotRead}</Text>
          <div><Button size="large" onClick={sessions.again}>{texts.retry}</Button></div>
        </>
      ) : !sessions.data ? (
        <Spinner size="tiny" label={texts.loading} />
      ) : sessions.data.length === 0 ? (
        <Text>{texts.noSession}</Text>
      ) : (
        <ul className={styles.list}>
          {openApplications(sessions.data).map((session) => (
            <li key={session.authorizationId} className={styles.session}>
              <Text>{session.clientName}</Text>
              <Text size={200} className={styles.since}>{texts.lastAccess(texts.dateTime(session.createdAt))}</Text>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
