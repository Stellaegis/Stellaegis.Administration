import { Button, Title2, makeStyles } from '@fluentui/react-components';
import { Add24Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { useParams } from 'react-router';
import { useAdministration } from './administration';
import { Compartment } from './Compartment';
import { CompartmentBadge } from './CompartmentBadge';
import { listCompartments, type Compartment as Listed } from './registry';
import { Listing, type Column } from './Listing';
import { NewCompartment } from './NewCompartment';
import { namesOf } from './pendingActs';
import { useTexts } from './texts';

const useStyles = makeStyles({ code: { width: '25%' }, state: { width: '110px' } });

/** A compartment with the name of its owner; `null` when it has none, or when the caller may not read it. */
type Row = Listed & { ownerName: string | null };

/** The compartments, a page at a time; one that is opened takes the screen, with its members. */
export function Compartments() {
  const { '*': address = '' } = useParams();
  const [name = '', member = ''] = address.split('/');
  return name ? <Compartment key={name} name={name} member={member} /> : <List />;
}

function List() {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const [creating, setCreating] = useState(false);
  const readsNames = rights.allowed.includes('users.read');
  const ownerOf = ({ owner, ownerName }: Row) => (owner === null ? texts.noOwner : ownerName ?? '');
  const columns: Column<Row>[] = [
    { title: texts.code, value: ({ compartment }) => compartment, className: styles.code },
    ...(readsNames ? [{ title: texts.owner, value: ownerOf, from: 760 }] : []),
    { title: texts.state, value: ({ status }) => <CompartmentBadge state={status} />, className: styles.state },
  ];

  return (
    <Listing
      label={texts.compartments}
      heading={<Title2 as="h1">{texts.compartments}</Title2>}
      path="/compartments"
      searchLabel={texts.searchCompartments}
      read={async (wanted, signal) => {
        const page = await listCompartments(api, wanted, signal);
        const names = readsNames ? await namesOf(api, page.items.map(({ owner }) => owner ?? ''), signal) : null;
        return { ...page, items: page.items.map((compartment) => ({ ...compartment, ownerName: names?.get(compartment.owner ?? '') ?? null })) };
      }}
      identify={({ compartment, displayName }) => ({ id: compartment, name: displayName })}
      columns={columns}
      card={({ compartment, status }) => ({ detail: compartment, badge: <CompartmentBadge state={status} /> })}
      count={texts.compartmentCount}
      nothing={{ title: texts.nobodyTitle, body: texts.noCompartmentBody }}
      actions={({ open }) => rights.allowed.includes('compartments.create') && (
        <>
          <Button size="large" icon={<Add24Regular />} onClick={() => setCreating(true)}>{texts.create}</Button>
          {creating && <NewCompartment onClose={() => setCreating(false)} onCreated={open} />}
        </>
      )}
    />
  );
}
