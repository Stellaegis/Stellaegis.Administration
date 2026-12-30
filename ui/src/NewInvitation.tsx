import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  Label,
  Radio,
  RadioGroup,
  Text,
  makeStyles,
  tokens,
  useId,
} from '@fluentui/react-components';
import { useState } from 'react';
import { useAdministration } from './administration';
import { inviteOperator, type Delivery } from './invitation';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({
  fields: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  roles: { display: 'flex', flexDirection: 'column' },
  application: { color: tokens.colorNeutralForeground3, paddingTop: tokens.spacingVerticalS },
  choice: { minHeight: '40px', overflowWrap: 'anywhere' },
  delivery: { minHeight: '40px', alignItems: 'center' },
});

/** The roles that may be given, by application; `name` is absent when there is one application only. */
export type OfferedRoles = { name?: string; roles: { name: string; title: string }[] };

type NewInvitationProps = { offered: OfferedRoles[]; onAsked: (email: string) => void; onClose: () => void };

/** Somebody invited to administer: an address and the roles they will hold, for somebody else to agree to. */
export function NewInvitation({ offered, onAsked, onClose }: NewInvitationProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, handDelivery } = useAdministration();
  const rolesLabel = useId('roles');
  const [email, setEmail] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [delivery, setDelivery] = useState<Delivery>('email');
  const { run, running, error } = useAction(async () => {
    await inviteOperator(api, { email: email.trim(), roles: chosen, delivery });
    onAsked(email.trim());
  });
  const complete = chosen.length > 0 && /^[^\s@]+@[^\s@]+$/.test(email.trim());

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
            <DialogTitle>{texts.inviteTitle}</DialogTitle>
            <DialogContent className={styles.fields}>
              {texts.inviteBody}
              <Field label={texts.email} required>
                <Input size="large" type="email" value={email} maxLength={320} readOnly={running} onChange={(_, { value }) => setEmail(value)} />
              </Field>
              <div role="group" aria-labelledby={rolesLabel} className={styles.roles}>
                <Label id={rolesLabel} required>{texts.roles}</Label>
                {offered.map(({ name: application, roles }) => (
                  <div key={application ?? ''} role={application && 'group'} aria-label={application} className={styles.roles}>
                    {application && <Text className={styles.application}>{application}</Text>}
                    {roles.map(({ name, title }) => (
                      <Checkbox
                        key={name}
                        className={styles.choice}
                        size="large"
                        label={title}
                        checked={chosen.includes(name)}
                        disabled={running}
                        onChange={(_, { checked }) => setChosen((roles) => (checked ? [...roles, name] : roles.filter((role) => role !== name)))}
                      />
                    ))}
                  </div>
                ))}
              </div>
              {handDelivery && (
                <Field label={texts.delivery} hint={texts.deliveryHints[delivery]}>
                  <RadioGroup value={delivery} disabled={running} onChange={(_, { value }) => setDelivery(value as Delivery)}>
                    <Radio className={styles.delivery} value="email" label={texts.deliveries.email} />
                    <Radio className={styles.delivery} value="hand" label={texts.deliveries.hand} />
                  </RadioGroup>
                </Field>
              )}
              {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
            </DialogContent>
            <DialogActions>
              <Button size="large" disabledFocusable={running} onClick={onClose}>{texts.cancel}</Button>
              <Button type="submit" appearance="primary" size="large" disabledFocusable={running || !complete}>{texts.invite}</Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
