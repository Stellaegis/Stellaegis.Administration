import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Spinner } from '@fluentui/react-components';
import type { User } from 'oidc-client-ts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router';
import { subjectOf } from './accounts';
import { AdministrationContext, type Administration } from './administration';
import type { Api, Rights } from './api';
import type { Host } from './host';
import { NoticePage, NoticeScreen } from './Notice';
import { accessTo, screensFor } from './screens';
import { SessionEnded, type Session } from './session';
import { Shell } from './Shell';
import { useTexts } from './texts';

export function App({ host, session, api, user }: { host: Host; session: Session; api: Api; user: User }) {
  const texts = useTexts();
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

  const administration = useMemo<Administration | null>(
    () => rights && { api, rights, subject: subjectOf(user.profile.sub), email: user.profile.email, invitationUrl: session.invitationUrl, handDelivery: host.handDelivery, signInAgain: (to) => session.signIn({ again: true, to }), signInBeside: () => session.signInBeside(), sessionEnded: () => setEnded(true), rightsChanged: () => void readRights() },
    [api, rights, user, session, host, readRights],
  );

  const signOut = <Button onClick={() => void session.signOut()}>{texts.signOut}</Button>;
  const proveSecondFactor = (
    <>
      <Button as="a" appearance="primary" href={`${session.accountUrl}/mfa/setup`} target="_blank" rel="noopener">
        {texts.secondFactorSetUp}
      </Button>
      <Button onClick={() => void session.signIn({ again: true })}>{texts.signInAgain}</Button>
    </>
  );

  let page;
  if (!rights) {
    page = failure ? (
      <NoticePage title={texts.unavailableTitle} body={texts.unavailableBody} detail={failure}>
        <Button appearance="primary" onClick={() => void readRights()}>{texts.retry}</Button>
        {signOut}
      </NoticePage>
    ) : (
      <Spinner label={texts.opening} />
    );
  } else {
    const screens = screensFor(rights);
    const open = screens.filter((screen) => accessTo(screen, rights) === 'allowed');
    const [first] = open;
    if (first) {
      page = (
        <AdministrationContext value={administration}>
          <BrowserRouter basename={host.basePath}>
            <Shell host={host} session={session} user={user} screens={open}>
              <Routes>
                <Route index element={<Navigate to={first.path} replace />} />
                {screens.map((screen) => {
                  const access = accessTo(screen, rights);
                  return (
                    <Route
                      key={screen.path}
                      path={`${screen.path}/*`}
                      element={
                        access === 'allowed' ? (
                          screen.content
                        ) : access === 'awaitingSecondFactor' ? (
                          <NoticeScreen title={texts.secondFactorTitle} body={texts.secondFactorBody}>{proveSecondFactor}</NoticeScreen>
                        ) : (
                          <NoticeScreen title={texts.noScreenAccessTitle} body={texts.noScreenAccessBody} />
                        )
                      }
                    />
                  );
                })}
                <Route path="*" element={<NoticeScreen title={texts.notFoundTitle} body={texts.notFoundBody}><Link to="/">{texts.backToStart}</Link></NoticeScreen>} />
              </Routes>
            </Shell>
          </BrowserRouter>
        </AdministrationContext>
      );
    } else if (screens.some((screen) => accessTo(screen, rights) === 'awaitingSecondFactor')) {
      page = (
        <NoticePage title={texts.secondFactorTitle} body={texts.secondFactorBody}>
          {proveSecondFactor}
          {signOut}
        </NoticePage>
      );
    } else {
      page = <NoticePage title={texts.noAccessTitle} body={texts.noAccessBody}>{signOut}</NoticePage>;
    }
  }

  return (
    <>
      {page}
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
