import { Button, Title2, makeStyles } from '@fluentui/react-components';
import { PersonAdd24Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { useParams } from 'react-router';
import { AccountBadge } from './AccountBadge';
import { listAccounts, type Account } from './accounts';
import { useAdministration } from './administration';
import { Listing, type Column } from './Listing';
import { NewPerson } from './NewPerson';
import { Person } from './Person';
import { useTexts } from './texts';

const useStyles = makeStyles({ emailColumn: { width: '40%' }, stateColumn: { width: '110px' } });

/** The accounts, a page at a time, and the record of the one that is open. */
export function People() {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const [adding, setAdding] = useState(false);
  const { '*': open = '' } = useParams();
  const columns: Column<Account>[] = [
    { title: texts.email, value: ({ email }) => email, className: styles.emailColumn },
    { title: texts.state, value: (account) => <AccountBadge account={account} />, className: styles.stateColumn },
    { title: texts.secondFactor, value: ({ mfaEnabled }) => (mfaEnabled ? texts.enabled : texts.notEnabled), from: 940 },
    { title: texts.lastSignIn, value: ({ lastLogin }) => (lastLogin ? texts.dateTime(lastLogin) : texts.never), from: 760 },
  ];

  return (
    <Listing
      label={texts.people}
      heading={<Title2 as="h1">{texts.people}</Title2>}
      path="/people"
      open={open}
      searchLabel={texts.searchPeople}
      read={(wanted, signal) => listAccounts(api, wanted, signal)}
      identify={({ userUniqueId, displayName }) => ({ id: userUniqueId, name: displayName })}
      columns={columns}
      card={(account) => ({ detail: account.email, badge: <AccountBadge account={account} /> })}
      count={texts.accountCount}
      nothing={{ title: texts.nobodyTitle, body: texts.nobodyBody }}
      actions={({ again, open: show }) => rights.allowed.includes('users.create') && (
        <>
          <Button size="large" icon={<PersonAdd24Regular />} onClick={() => setAdding(true)}>{texts.add}</Button>
          {adding && (
            <NewPerson
              onClose={() => setAdding(false)}
              onCreated={(id) => {
                setAdding(false);
                again();
                show(id);
              }}
            />
          )}
        </>
      )}
      recordLabel={texts.person}
      record={(id, onChanged) => <Person id={id} onChanged={onChanged} />}
    />
  );
}
