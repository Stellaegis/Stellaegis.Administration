import { Field, Input } from '@fluentui/react-components';
import { useState } from 'react';
import { useAdministration } from './administration';
import { codeFrom, createCompartment, isCode, type User } from './registry';
import { Form } from './Form';
import { PersonPicker } from './PersonPicker';
import { useTexts } from './texts';

/** A compartment, with its owner when they are known already. */
export function NewCompartment({ onCreated, onClose }: { onCreated: (compartment: string) => void; onClose: () => void }) {
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const [displayName, setDisplayName] = useState('');
  // Follows the name until it is typed over.
  const [typed, setTyped] = useState<string | null>(null);
  const [owner, setOwner] = useState<User | null>(null);
  const code = typed ?? codeFrom(displayName);
  const wrong = code !== '' && !isCode(code);
  const maySeat = ['ownership.designate', 'directory.read'].every((operation) => rights.allowed.includes(operation));

  return (
    <Form
      title={texts.createCompartment}
      action={texts.create}
      complete={displayName.trim() !== '' && isCode(code)}
      submit={async () => onCreated((await createCompartment(api, { compartment: code, displayName: displayName.trim(), owner: owner?.subject ?? null })).compartment)}
      onClose={onClose}
    >
      {(running) => (
        <>
          <Field label={texts.name} required>
            <Input size="large" value={displayName} maxLength={200} readOnly={running} onChange={(_, { value }) => setDisplayName(value)} />
          </Field>
          <Field label={texts.code} required hint={texts.codeHint} {...(wrong && { validationMessage: texts.codeWrong })}>
            <Input size="large" value={code} maxLength={63} spellCheck={false} autoCapitalize="none" readOnly={running} onChange={(_, { value }) => setTyped(value)} />
          </Field>
          {maySeat && <PersonPicker label={texts.owner} hint={texts.ownerHint} running={running} chosen={owner} onChosen={setOwner} />}
        </>
      )}
    </Form>
  );
}
