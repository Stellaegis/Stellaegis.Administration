import { Button, Spinner, Text, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { titlesOfCompartments } from './registry';
import { Confirm, type Question } from './Confirm';
import { Notice } from './Notice';
import { decide, listRequests, namesOf } from './pendingActs';
import { ProposedRole } from './ProposedRole';
import { isReadable, type Request } from './request';
import { readRoleNames } from './roleNames';
import { Said } from './Said';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  root: { boxSizing: 'border-box', width: '100%', maxWidth: '760px', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  muted: { color: tokens.colorNeutralForeground2 },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  request: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    overflowWrap: 'anywhere',
  },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalM },
});

/** The request its author signed in again to validate, in the address they come back to. */
const VALIDATING = 'validate';

/** What waits to be validated: by another administrator, or by its author when there is none. */
export function Requests() {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights, subject, signInAgain } = useAdministration();
  const may = (operation: string) => rights.allowed.includes(operation);
  const [question, setQuestion] = useState<Question | null>(null);
  const [done, setDone] = useState('');
  const [params, setParams] = useSearchParams();
  const validating = params.get(VALIDATING);

  const requests = useLoad('requests', async (signal) => {
    const [open, known] = await Promise.all([listRequests(api, signal), readRoleNames({ api, rights }, texts, signal)]);
    const places = open.flatMap(({ compartment }) => compartment ?? []);
    return { open, known, places: rights.manyCompartments && may('compartments.read') ? await titlesOfCompartments(api, places, signal) : new Map<string, string>(), names: may('users.read') ? await namesOf(api, open.flatMap(({ subject, proposedBy }) => [subject ?? '', proposedBy]), signal) : new Map<string, string>() };
  });

  let content;
  let resumed: Question | undefined;
  if (requests.error) {
    content = (
      <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={requests.error.message}>
        <Button appearance="primary" onClick={requests.again}>{texts.retry}</Button>
      </Notice>
    );
  } else if (!requests.data) {
    content = <Spinner label={texts.loading} />;
  } else if (requests.data.open.length === 0) {
    content = <Text>{texts.noRequest}</Text>;
  } else {
    const { open, known, names, places } = requests.data;
    const { titleOf } = known;
    const currentOf = (request: Request) => known.roles.find(({ name }) => name === request.role);
    const who = (actor: string | null) => (actor === null ? '' : names.get(actor) ?? actor);
    const what = (request: Request) => {
      const role = titleOf(request.role ?? '');
      switch (request.kind) {
        case 'platform_role': return texts.requestRole(role, who(request.subject));
        case 'role_definition':
          // Without the roles, nothing tells a new one from one that changes.
          if (!may('roles.read')) {
            return texts.requestRoleDefinition(request.definition?.displayName ?? role);
          }
          return currentOf(request) ? texts.requestRoleChange(role) : texts.requestRoleCreation(request.definition?.displayName ?? role);
        case 'operator_invitation': return texts.requestInvitation(request.invitation?.email ?? '', (request.invitation?.roles ?? []).map(titleOf).join(', '));
        case 'ownership_rescue': return texts.requestOwner(who(request.subject), rights.manyCompartments && request.compartment ? places.get(request.compartment) ?? request.compartment : null);
        case 'hand_delivery': return texts.requestHandDelivery(who(request.subject));
        default: return texts.requestOther(request.kind);
      }
    };
    const ask = (request: Request, title: string, action: string, decision: 'validate' | 'reject', said: string) =>
      setQuestion({
        title,
        action,
        body: what(request),
        act: async () => {
          await decide(api, request, decision);
          setDone(said);
          requests.again();
        },
      });
    // Alone, its author signs in again, unless they just did: the registry says so. Back here, they confirm; a second
    // refusal is said rather than sending them round.
    const alone = (request: Request): Question => ({
      title: texts.validateTitle,
      action: texts.validate,
      body: validating === request.actId ? what(request) : texts.validateAloneBody(what(request)),
      act: async () => {
        try {
          await decide(api, request, 'validate');
        } catch (error) {
          if (validating !== request.actId && error instanceof ApiError && error.code === 'Act.SignInRequired') {
            return signInAgain(`/requests?${new URLSearchParams({ [VALIDATING]: request.actId })}`);
          }
          throw error;
        }
        setDone(texts.requestValidated);
        requests.again();
      },
    });
    const asked = open.find((request) => request.actId === validating && request.mayValidateAlone && isReadable(request));
    resumed = asked && may('validations.decide') ? alone(asked) : undefined;
    content = (
      <ul className={styles.list}>
        {open.map((request) => {
          const own = request.proposedBy === subject;
          const readable = isReadable(request);
          return (
            <li key={request.actId} className={styles.request}>
              <Text weight="semibold">{what(request)}</Text>
              <Text className={styles.muted}>{texts.requestedBy(own ? null : who(request.proposedBy), texts.dateTime(request.proposedAt), texts.dateTime(request.expiresAt))}</Text>
              {request.definition && <ProposedRole proposed={request.definition} current={currentOf(request)} place={known.place} nameOfApplication={known.applicationName} titleOf={titleOf} />}
              {request.invitation && <Text>{request.invitation.delivery === 'hand' ? texts.invitationByHand : texts.invitationByMail}</Text>}
              {own && (readable || !request.mayValidateAlone) && <Text className={styles.muted}>{request.mayValidateAlone ? texts.aloneRequest : texts.ownRequest}</Text>}
              {(!own || request.mayValidateAlone) && !readable && <Text className={styles.muted}>{texts.requestUnreadable}</Text>}
              {may('validations.decide') && (
                <div className={styles.actions}>
                  {own ? (
                    <>
                      {request.mayValidateAlone && readable && <Button size="large" appearance="primary" onClick={() => setQuestion(alone(request))}>{texts.validate}</Button>}
                      <Button size="large" onClick={() => ask(request, texts.withdrawTitle, texts.withdraw, 'reject', texts.requestWithdrawn)}>{texts.withdraw}</Button>
                    </>
                  ) : (
                    <>
                      {readable && <Button size="large" appearance="primary" onClick={() => ask(request, texts.validateTitle, texts.validate, 'validate', texts.requestValidated)}>{texts.validate}</Button>}
                      <Button size="large" onClick={() => ask(request, texts.rejectTitle, texts.reject, 'reject', texts.requestRejected)}>{texts.reject}</Button>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const asking = question ?? resumed;
  const close = () => {
    setQuestion(null);
    if (validating !== null) {
      setParams({}, { replace: true });
    }
  };
  return (
    <div className={styles.root}>
      <Title2 as="h1">{texts.requests}</Title2>
      <Text className={styles.muted}>{texts.requestsBody}</Text>
      <div role="status">{done && !requests.loading && <Said intent="success" title={done} />}</div>
      {content}
      {asking && <Confirm question={asking} onClose={close} />}
    </div>
  );
}
