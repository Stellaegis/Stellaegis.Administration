import { Checkbox, Label, Text, makeStyles, tokens, useId } from '@fluentui/react-components';
import { useState } from 'react';
import { useAdministration } from './administration';
import { addMember, type Compartment, type User } from './registry';
import { Form } from './Form';
import { PersonPicker } from './PersonPicker';
import type { Offered } from './roleNames';
import { useTexts } from './texts';

const useStyles = makeStyles({
  roles: { display: 'flex', flexDirection: 'column' },
  application: { color: tokens.colorNeutralForeground3, paddingTop: tokens.spacingVerticalS },
  choice: { minHeight: '40px', overflowWrap: 'anywhere' },
});

/** Somebody who has an account, made a member with their first roles. */
export function NewMember({ compartment, offered, onDone, onClose }: { compartment: Compartment; offered: Offered[]; onDone: (person: string) => void; onClose: () => void }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const rolesLabel = useId('roles');
  const [person, setPerson] = useState<User | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <Form
      title={texts.addMemberTitle(compartment.displayName)}
      action={texts.add}
      complete={person !== null}
      submit={async () => {
        if (person) {
          await addMember(api, compartment.compartment, person.subject, chosen);
          onDone(person.displayName);
        }
      }}
      onClose={onClose}
    >
      {(running) => (
        <>
          <PersonPicker label={texts.person} hint={texts.addMemberHint} required running={running} chosen={person} onChosen={setPerson} except={compartment.owner} />
          {rights.allowed.includes('memberships.grant') && offered.length > 0 && (
            <div role="group" aria-labelledby={rolesLabel} className={styles.roles}>
              <Label id={rolesLabel}>{texts.roles}</Label>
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
          )}
        </>
      )}
    </Form>
  );
}
