import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Spinner,
  Text,
  Title1,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import type { User } from 'oidc-client-ts';
import { useCallback, useEffect, useState } from 'react';
import type { Api, Rights } from './api';
import { Notice } from './Notice';
import { SessionEnded, type Session } from './session';
import { texts } from './texts';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: tokens.spacingVerticalM, padding: tokens.spacingHorizontalL },
  name: { overflowWrap: 'anywhere' },
});

export function App({ session, api, user }: { session: Session; api: Api; user: User }) {
  const styles = useStyles();
  const [rights, setRights] = useState<Rights | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);

  const readRights = useCallback(async () => {
    try {
      setRights(await api.rights());
      setFailure(null);
    } catch (error) {
      if (error instanceof SessionEnded) {
        setEnded(true);
      } else {
        setFailure(error instanceof Error ? error.message : String(error));
      }
    }
  }, [api]);

  // Read on arrival, and again when the person comes back to the tab: their rights may have changed meanwhile.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void readRights();
      }
    };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [readRights]);

  const signOut = <Button onClick={() => void session.signOut()}>{texts.signOut}</Button>;

  let screen;
  if (!rights) {
    screen = failure ? (
      <Notice title={texts.unavailableTitle} body={texts.unavailableBody} detail={failure}>
        <Button appearance="primary" onClick={() => void readRights()}>{texts.retry}</Button>
        {signOut}
      </Notice>
    ) : (
      <Spinner label={texts.opening} />
    );
  } else if (rights.allowed.length === 0 && rights.awaitingSecondFactor.length > 0) {
    screen = (
      <Notice title={texts.secondFactorTitle} body={texts.secondFactorBody}>
        <Button as="a" appearance="primary" href={`${session.accountUrl}/mfa/setup`} target="_blank" rel="noopener">
          {texts.secondFactorSetUp}
        </Button>
        <Button onClick={() => void session.signIn({ again: true })}>{texts.signInAgain}</Button>
        {signOut}
      </Notice>
    );
  } else if (rights.allowed.length === 0) {
    screen = <Notice title={texts.noAccessTitle} body={texts.noAccessBody}>{signOut}</Notice>;
  } else {
    screen = (
      <main className={styles.root}>
        <Title1 as="h1">{texts.administration}</Title1>
        <Text className={styles.name}>{user.profile.name ?? user.profile.email}</Text>
        {signOut}
      </main>
    );
  }

  return (
    <>
      {screen}
      <Dialog open={ended} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{texts.endedTitle}</DialogTitle>
            <DialogContent>{texts.endedBody}</DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={() => void session.signIn()}>{texts.signInAgain}</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </>
  );
}
