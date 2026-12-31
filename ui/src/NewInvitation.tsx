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
import type { Delivery } from './invitation';
import { refusalIn } from './refusal';
import type { Offered } from './roleNames';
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

/** What was filled in. */
export type Asked = { email: string; roles: string[]; delivery: Delivery; designatesOwner: boolean };

type NewInvitationProps = {
  title: string;
  body: string;
  deliveryHints: Record<Delivery, string>;
  offered: Offered[];
  /** Whether an invitation without a role is refused. */
  rolesRequired: boolean;
  /** Whether the person may become the owner of what they are invited to. */
  mayOwn?: boolean;
  ask: (asked: Asked) => Promise<void>;
  onClose: () => void;
};

/** Somebody invited: an address, and the roles they will hold. */
export function NewInvitation({ title, body, deliveryHints, offered, rolesRequired, mayOwn = false, ask, onClose }: NewInvitationProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { handDelivery } = useAdministration();
  const rolesLabel = useId('roles');
  const [email, setEmail] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [delivery, setDelivery] = useState<Delivery>('email');
  const [designatesOwner, setDesignatesOwner] = useState(false);
  const { run, running, error } = useAction(() => ask({ email: email.trim(), roles: chosen, delivery, designatesOwner }));
  const complete = (chosen.length > 0 || !rolesRequired) && /^[^\s@]+@[^\s@]+$/.test(email.trim());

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
            <DialogTitle>{title}</DialogTitle>
            <DialogContent className={styles.fields}>
              {body}
              <Field label={texts.email} required>
                <Input size="large" type="email" value={email} maxLength={320} readOnly={running} onChange={(_, { value }) => setEmail(value)} />
              </Field>
              {mayOwn && (
                <Checkbox className={styles.choice} size="large" label={texts.becomesOwner} checked={designatesOwner} disabled={running} onChange={(_, { checked }) => setDesignatesOwner(checked === true)} />
              )}
              {offered.length > 0 && <div role="group" aria-labelledby={rolesLabel} className={styles.roles}>
                <Label id={rolesLabel} required={rolesRequired}>{texts.roles}</Label>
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
              </div>}
              {handDelivery && (
                <Field label={texts.delivery} hint={deliveryHints[delivery]}>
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
