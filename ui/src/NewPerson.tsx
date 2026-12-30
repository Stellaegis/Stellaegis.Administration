import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, makeStyles, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { createAccount } from './accounts';
import { useAdministration } from './administration';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({ fields: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } });

/** An account for somebody, who chooses their password by the link they receive. */
export function NewPerson({ onCreated, onClose }: { onCreated: (id: string) => void; onClose: () => void }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api } = useAdministration();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const { run, running, error } = useAction(async () => {
    const { userUniqueId } = await createAccount(api, { displayName: displayName.trim(), email: email.trim() });
    onCreated(userUniqueId);
  });
  const complete = displayName.trim() !== '' && /^[^\s@]+@[^\s@]+$/.test(email.trim());

  return (
    <Dialog open onOpenChange={(_, { open }) => { if (!open && !running) onClose(); }}>
      <DialogSurface>
        <form
          noValidate
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            if (complete) {
              void run();
            }
          }}
        >
          <DialogBody>
            <DialogTitle>{texts.addPerson}</DialogTitle>
            <DialogContent className={styles.fields}>
              {texts.addPersonBody}
              <Field label={texts.name} required>
                <Input size="large" value={displayName} maxLength={200} readOnly={running} onChange={(_, { value }) => setDisplayName(value)} />
              </Field>
              <Field label={texts.email} required>
                <Input size="large" type="email" value={email} readOnly={running} onChange={(_, { value }) => setEmail(value)} />
              </Field>
              {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
            </DialogContent>
            <DialogActions>
              <Button size="large" disabledFocusable={running} onClick={onClose}>{texts.cancel}</Button>
              <Button type="submit" appearance="primary" size="large" disabledFocusable={running || !complete}>{texts.add}</Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
