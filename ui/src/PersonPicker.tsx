import { Field, Radio, RadioGroup, SearchBox, Spinner, Text, makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useRef, useState } from 'react';
import { useAdministration } from './administration';
import { findUsers, type User } from './registry';
import { SEARCH_LENGTH } from './page';
import { refusalIn } from './refusal';
import { useTexts } from './texts';
import { useLoad } from './useLoad';

/** Few enough to read at a glance; a longer search tells the others apart. */
const SHOWN = 8;

const TYPING_MS = 300;

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  // Fluent bounds it, and it fills its field here.
  search: { width: '100%', maxWidth: 'none' },
  found: { minHeight: '40px' },
  choice: { minHeight: '40px', alignItems: 'center' },
  person: { display: 'flex', flexDirection: 'column', overflowWrap: 'anywhere' },
  muted: { color: tokens.colorNeutralForeground3 },
});

type PickerProps = {
  label: string;
  hint?: string;
  required?: boolean;
  running: boolean;
  chosen: User | null;
  onChosen: (user: User | null) => void;
  /** The one who cannot be chosen here, beside whoever is blocked: the owner already there, for one. */
  except?: string | null;
};

/** Somebody among the people the registry knows, found by their name or their address. */
export function PersonPicker({ label, hint, required = false, running, chosen, onChosen, except = null }: PickerProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, subject } = useAdministration();
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const found = useLoad(search, async (signal) => (search ? findUsers(api, search, SHOWN, signal) : null));

  const look = (wanted: string) => {
    clearTimeout(timer.current);
    if (wanted.trim() !== search) {
      onChosen(null);
      setSearch(wanted.trim());
    }
  };
  // Nobody acts on themselves here: the registry refuses it.
  const unavailable = (user: User) => (user.status !== 'active' ? texts.accountStates.blocked : user.subject === subject ? texts.yourself : user.subject === except ? texts.owner : null);

  return (
    <div className={styles.root}>
      <Field label={label} required={required} {...(hint && { hint })}>
        <SearchBox
          size="large"
          className={styles.search}
          value={text}
          maxLength={SEARCH_LENGTH}
          placeholder={texts.searchPeople}
          disabled={running}
          onChange={(_, { value }) => {
            setText(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => look(value), TYPING_MS);
          }}
          onKeyDown={(event) => {
            // The Enter of the search is not that of the form.
            if (event.key === 'Enter') {
              event.preventDefault();
              look(text);
            }
          }}
        />
      </Field>
      {search && (
        <div className={styles.found} aria-busy={found.loading}>
          {found.error ? (
            <Text role="status">{refusalIn(found.error, { 'Search.Invalid': texts.searchTooLongBody })}</Text>
          ) : !found.data ? (
            <Spinner size="tiny" label={texts.loading} />
          ) : found.data.users.length === 0 ? (
            <Text role="status">{texts.nobodyFound}</Text>
          ) : (
            <>
              <RadioGroup
                aria-label={label}
                value={chosen?.subject ?? ''}
                disabled={running}
                onChange={(_, { value }) => onChosen(found.data?.users.find((user) => user.subject === value) ?? null)}
              >
                {found.data.users.map((user) => {
                  const why = unavailable(user);
                  return (
                    <Radio
                      key={user.subject}
                      className={styles.choice}
                      value={user.subject}
                      disabled={why !== null}
                      label={(
                        <span className={styles.person}>
                          <Text>{user.displayName}{why && ` (${why})`}</Text>
                          <Text size={200} className={styles.muted}>{user.email}</Text>
                        </span>
                      )}
                    />
                  );
                })}
              </RadioGroup>
              {found.data.more && <Text size={200} className={styles.muted}>{texts.moreFound(SHOWN)}</Text>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
