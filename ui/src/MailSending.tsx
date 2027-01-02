import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  Select,
  Spinner,
  Subtitle2,
  Text,
  Title2,
  makeStyles,
  tokens,
  type InputProps,
} from '@fluentui/react-components';
import { useRef, useState } from 'react';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { Confirm, type Question } from './Confirm';
import { Notice } from './Notice';
import {
  configOf,
  domainOf,
  faultsOf,
  formOf,
  keepsPassword,
  readRelay,
  removeRelay,
  sameForm,
  saveRelay,
  tryRelay,
  withSecurity,
  type Authentication,
  type Fault,
  type Mismatch,
  type Relay,
  type RelayForm,
  type Security,
  type SenderPolicy,
  type TrialResult,
} from './relay';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';
import { SessionEnded } from './session';
import { useLoad } from './useLoad';

const useStyles = makeStyles({
  root: { boxSizing: 'border-box', width: '100%', maxWidth: '760px', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
  },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  row: { display: 'flex', flexWrap: 'wrap', alignItems: 'start', gap: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}` },
  // One beside the other while each keeps this width.
  half: { flexGrow: 1, flexShrink: 1, flexBasis: '220px', minWidth: 0 },
  // As wide as its field, not as its longest choice.
  select: { minWidth: 0, '& select': { width: '100%', minWidth: 0, textOverflow: 'ellipsis' } },
  muted: { color: tokens.colorNeutralForeground2 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalM },
  file: { display: 'none' },
  chosen: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: tokens.spacingHorizontalM, overflowWrap: 'anywhere' },
  answer: { display: 'block', marginTop: tokens.spacingVerticalXS, fontFamily: tokens.fontFamilyMonospace, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
});

/** The relay the platform sends its mail through: set, removed and tried here, or shown when it is deployed with the host. */
export function MailSending() {
  const styles = useStyles();
  const texts = useTexts();
  const { api } = useAdministration();
  const [version, setVersion] = useState(0);
  const relay = useLoad(`relay ${version}`, (signal) => readRelay(api, signal));

  if (relay.error) {
    return (
      <div className={styles.root}>
        <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={relay.error.message}>
          <Button appearance="primary" onClick={relay.again}>{texts.retry}</Button>
        </Notice>
      </div>
    );
  }
  if (!relay.data) {
    return <div className={styles.root}><Spinner label={texts.loading} /></div>;
  }
  // The form is born again of each relay read, so that a secret typed does not outlive its saving.
  return <Settings key={relay.loading ? 'former' : version} relay={relay.data} waiting={relay.loading} saved={version > 0} onChanged={() => setVersion((count) => count + 1)} />;
}

type SettingsProps = { relay: Relay; waiting: boolean; saved: boolean; onChanged: () => void };

function Settings({ relay, waiting, saved, onChanged }: SettingsProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights, signInBeside } = useAdministration();
  const stored = relay.config;
  const mayWrite = rights.allowed.includes('messaging.write');
  const editable = relay.editable && mayWrite;
  const [initial] = useState(() => formOf(stored));
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [removing, setRemoving] = useState(false);
  const formElement = useRef<HTMLFormElement>(null);
  const changed = !sameForm(form, initial);
  const faults = faultsOf(form, stored);

  const [question, setQuestion] = useState<Question | null>(null);

  // The routes ask for a recent sign-in. It is done in a window beside, the form staying as it is, then the change goes on by
  // itself; a second refusal is said in the dialog rather than sending the person round.
  const change = async (send: () => Promise<unknown>) => {
    try {
      await send();
      onChanged();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'Messaging.SignInRequired') {
        throw error;
      }
      setQuestion({
        title: texts.signInFirstTitle,
        body: texts.signInFirstBody,
        action: texts.signInAgain,
        act: async () => {
          await signInBeside().catch((failure) => {
            throw failure instanceof SessionEnded ? failure : new Error(texts.signInNotDone, { cause: failure });
          });
          await send().catch((refused) => {
            throw refused instanceof SessionEnded ? refused : new Error(refusalIn(refused, texts.relayRefusals), { cause: refused });
          });
          onChanged();
        },
      });
    }
  };
  const save = useAction(() => change(() => saveRelay(api, configOf(form, stored))));
  const remove = useAction(() => change(() => removeRelay(api)));
  const busy = save.running || remove.running || waiting;

  const submit = () => {
    setAttempted(true);
    if (faults.size === 0) {
      void save.run();
    } else {
      // The first field at fault, once it says so.
      setTimeout(() => formElement.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
    }
  };

  return (
    <div className={styles.root}>
      <Title2 as="h1">{texts.mailSending}</Title2>
      <Text className={styles.muted}>{texts.mailSendingBody}</Text>
      {!stored && <Said intent="warning" title={texts.noRelayTitle}>{texts.noRelayBody}</Said>}
      {!relay.editable && <Said intent="info" title={texts.relayDeployedTitle}>{texts.relayDeployedBody}</Said>}
      {saved && !changed && !waiting && !attempted && <Said intent="success" title={stored ? texts.relaySaved : texts.relayRemoved} />}

      <form
        ref={formElement}
        className={styles.form}
        noValidate
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Fields form={form} setForm={setForm} relay={relay} disabled={!editable || busy} faults={attempted ? faults : new Set()} />
        {save.error && <Said intent="error" title={texts.notSavedTitle}>{refusalIn(save.error, texts.relayRefusals)}</Said>}
        {remove.error && <Said intent="error" title={texts.notRemovedTitle}>{refusalIn(remove.error, texts.relayRefusals)}</Said>}
        {editable && (
          <div className={styles.actions}>
            <Button type="submit" appearance="primary" size="large" disabledFocusable={busy || !changed}>{texts.save}</Button>
            {changed && (
              <Button size="large" disabledFocusable={busy} onClick={() => { setForm(initial); setAttempted(false); save.clear(); }}>{texts.undoChanges}</Button>
            )}
            {stored && !changed && <Button size="large" disabledFocusable={busy} onClick={() => setRemoving(true)}>{texts.removeRelay}</Button>}
          </div>
        )}
      </form>

      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}

      {stored && mayWrite && <Trial blocked={changed || busy} />}

      <Dialog open={removing} onOpenChange={(_, { open }) => setRemoving(open)}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{texts.removeRelayTitle}</DialogTitle>
            <DialogContent>{texts.removeRelayBody}</DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement><Button size="large">{texts.cancel}</Button></DialogTrigger>
              <Button appearance="primary" size="large" onClick={() => { setRemoving(false); void remove.run(); }}>{texts.remove}</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
}

type FieldsProps = { form: RelayForm; setForm: (form: RelayForm) => void; relay: Relay; disabled: boolean; faults: Set<Fault> };

function Fields({ form, setForm, relay, disabled, faults }: FieldsProps) {
  const styles = useStyles();
  const texts = useTexts();
  const stored = relay.config?.transports.default;
  const set = (change: Partial<RelayForm>) => setForm({ ...form, ...change });
  const said = (fault: Fault) => (faults.has(fault) ? texts.relayFaults[fault] : undefined);
  const text = (key: keyof RelayForm, more?: InputProps) => (
    <Input size="large" value={form[key]} disabled={disabled} onChange={(_, { value }) => set({ [key]: value })} {...more} />
  );
  const passwordKept = keepsPassword(form, relay.config);
  // The server changed under a password already given: said before the attempt, not after.
  const passwordAsked = Boolean(stored?.credentials?.password) && !passwordKept;

  return (
    <>
      <section className={styles.section}>
        <Subtitle2 as="h2">{texts.mailServer}</Subtitle2>
        <Field label={texts.serverName} hint={texts.serverNameHint} required validationMessage={said('host')}>
          {text('host', { inputMode: 'url', spellCheck: false })}
        </Field>
        <div className={styles.row}>
          <Field className={styles.half} label={texts.encryption}>
            <Select className={styles.select} size="large" value={form.security} disabled={disabled} onChange={(_, { value }) => setForm(withSecurity(form, value as Security))}>
              <option value="startTls">{texts.encryptions.startTls}</option>
              <option value="sslOnConnect">{texts.encryptions.sslOnConnect}</option>
              <option value="none">{texts.encryptions.none}</option>
            </Select>
          </Field>
          <Field className={styles.half} label={texts.port} required validationMessage={said('port')}>
            {text('port', { inputMode: 'numeric' })}
          </Field>
        </div>
        {form.security === 'none' && <Said intent="warning" title={texts.notEncryptedTitle}>{texts.notEncryptedBody}</Said>}
      </section>

      <section className={styles.section}>
        <Subtitle2 as="h2">{texts.serverSignIn}</Subtitle2>
        <Field label={texts.signInMethod} hint={form.auth === 'none' ? texts.signInNoneHint : undefined}>
          <Select className={styles.select} size="large" value={form.auth} disabled={disabled} onChange={(_, { value }) => set({ auth: value as Authentication })}>
            <option value="basic">{texts.signInMethods.basic}</option>
            <option value="clientCert">{texts.signInMethods.clientCert}</option>
            <option value="none">{texts.signInMethods.none}</option>
          </Select>
        </Field>
        {form.auth === 'basic' && (
          <div className={styles.row}>
            <Field className={styles.half} label={texts.userName} required validationMessage={said('username')}>
              {text('username', { autoComplete: 'off', spellCheck: false })}
            </Field>
            <Field
              className={styles.half}
              label={texts.passwordOrKey}
              required={!passwordKept}
              hint={passwordKept ? texts.passwordKept : passwordAsked ? texts.passwordAsked : undefined}
              validationMessage={said('password')}
            >
              {text('password', { type: 'password', autoComplete: 'new-password', placeholder: passwordKept ? stored?.credentials?.password ?? '' : '' })}
            </Field>
          </div>
        )}
        {form.auth === 'clientCert' && (
          <div className={styles.row}>
            <Certificate
              className={styles.half}
              kept={Boolean(stored?.credentials?.certificatePfxBase64) && !form.certificate}
              disabled={disabled}
              fault={said('certificate')}
              onChosen={(certificate) => set({ certificate })}
            />
            <Field className={styles.half} label={texts.certificatePassword} hint={stored?.credentials?.certificatePassword && !form.certificate ? texts.passwordKept : undefined}>
              {text('certificatePassword', { type: 'password', autoComplete: 'new-password' })}
            </Field>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <Subtitle2 as="h2">{texts.sender}</Subtitle2>
        <div className={styles.row}>
          <Field className={styles.half} label={texts.senderAddress} hint={texts.senderAddressHint} required validationMessage={said('senderAddress')}>
            {text('senderAddress', { type: 'email', autoComplete: 'off' })}
          </Field>
          <Field className={styles.half} label={texts.senderName}>{text('senderName', { autoComplete: 'off' })}</Field>
        </div>
        <Accordion collapsible defaultOpenItems={faults.has('senderDomain') || faults.has('returnAddress') ? ['more'] : []} key={faults.has('senderDomain') || faults.has('returnAddress') ? 'fault' : 'calm'}>
          <AccordionItem value="more">
            <AccordionHeader size="large">{texts.moreSettings}</AccordionHeader>
            <AccordionPanel>
              <div className={styles.form}>
                <Field label={texts.sendersAccepted} hint={texts.sendersAcceptedHint}>
                  <Select className={styles.select} size="large" value={form.policy} disabled={disabled} onChange={(_, { value }) => set({ policy: value as SenderPolicy })}>
                    <option value="domainAuthorized">{texts.senderPolicies.domainAuthorized}</option>
                    <option value="mailboxBound">{texts.senderPolicies.mailboxBound}</option>
                    <option value="ipUnrestricted">{texts.senderPolicies.ipUnrestricted}</option>
                  </Select>
                </Field>
                {form.policy === 'domainAuthorized' && (
                  <Field label={texts.domains} hint={texts.domainsHint} validationMessage={said('senderDomain')}>
                    {text('domains', { placeholder: domainOf(form.senderAddress), spellCheck: false })}
                  </Field>
                )}
                {form.policy === 'domainAuthorized' && (
                  <Field label={texts.otherSender}>
                    <Select className={styles.select} size="large" value={form.mismatch} disabled={disabled} onChange={(_, { value }) => set({ mismatch: value as Mismatch })}>
                      <option value="degrade">{texts.otherSenders.degrade}</option>
                      <option value="reject">{texts.otherSenders.reject}</option>
                    </Select>
                  </Field>
                )}
                <Field label={texts.returnAddress} hint={texts.returnAddressHint} validationMessage={said('returnAddress')}>
                  {text('returnAddress', { type: 'email', autoComplete: 'off' })}
                </Field>
              </div>
            </AccordionPanel>
          </AccordionItem>
        </Accordion>
      </section>
    </>
  );
}

type CertificateProps = { className: string; kept: boolean; disabled: boolean; fault: string | undefined; onChosen: (base64: string) => void };

function Certificate({ className, kept, disabled, fault, onChosen }: CertificateProps) {
  const styles = useStyles();
  const texts = useTexts();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');

  const read = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    setName(file.name);
    onChosen(btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')));
  };

  return (
    <Field className={className} label={texts.certificate} hint={texts.certificateHint} validationMessage={fault} required={!kept}>
      {(field) => (
        <div className={styles.chosen}>
          <Button {...field} size="large" disabled={disabled} onClick={() => input.current?.click()}>{texts.chooseFile}</Button>
          <Text>{name || (kept ? texts.certificateKept : texts.noFile)}</Text>
          <input
            ref={input}
            className={styles.file}
            type="file"
            accept=".pfx,.p12"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = '';
              if (file) {
                void read(file);
              }
            }}
          />
        </div>
      )}
    </Field>
  );
}

/** Sends one message through the relay saved, and says what the server answered, in its own words. */
function Trial({ blocked }: { blocked: boolean }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, email } = useAdministration();
  const [to, setTo] = useState(email ?? '');
  const [result, setResult] = useState<(TrialResult & { to: string }) | null>(null);
  const trial = useAction(async (address: string) => {
    setResult(null);
    setResult({ ...(await tryRelay(api, address)), to: address });
  });

  return (
    <form
      className={styles.section}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void trial.run(to.trim());
      }}
    >
      <Subtitle2 as="h2">{texts.trial}</Subtitle2>
      <Field label={texts.trialTo} hint={blocked ? texts.trialAfterSaving : undefined}>
        <Input size="large" type="email" value={to} disabled={blocked} readOnly={trial.running} onChange={(_, { value }) => setTo(value)} />
      </Field>
      <div className={styles.actions}>
        <Button type="submit" size="large" disabledFocusable={blocked || trial.running || !to.includes('@')}>{texts.sendTrial}</Button>
        {trial.running && <Spinner size="tiny" label={texts.trialRunning} />}
      </div>
      <div role="status">
        {!blocked && trial.error && <Said intent="error" title={texts.trialNotSent}>{refusalIn(trial.error, texts.relayRefusals)}</Said>}
        {!blocked && result?.outcome === 'accepted' && <Said intent="success" title={texts.trialAccepted}>{texts.trialAcceptedBody(result.to, result.from.address)}</Said>}
        {!blocked && result && result.outcome !== 'accepted' && (
          <Said intent="error" title={texts.trialFailures[result.outcome].title}>
            {texts.trialFailures[result.outcome].body}
            {result.answer && <span className={styles.answer}>{result.answer}</span>}
          </Said>
        )}
      </div>
    </form>
  );
}
