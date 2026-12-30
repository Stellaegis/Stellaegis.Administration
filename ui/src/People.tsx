import {
  Button,
  SearchBox,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  Title2,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { PersonAdd24Regular } from '@fluentui/react-icons';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams, type To } from 'react-router';
import { AccountBadge } from './AccountBadge';
import { PAGE_SIZE, SEARCH_LENGTH, listAccounts, type Account } from './accounts';
import { useAdministration } from './administration';
import { ApiError } from './api';
import { NewPerson } from './NewPerson';
import { Notice } from './Notice';
import { Person } from './Person';
import { useTexts, type Texts } from './texts';
import { useLoad } from './useLoad';
import { useWidth } from './useWidth';

/** Under this width, the record takes the place of the list rather than a side of it. */
const SIDE_BY_SIDE = 860;

/** Under this width of the list itself, its rows are cards. */
const AS_TABLE = 560;

/** The time a person may take between two letters. */
const TYPING_MS = 300;

const useStyles = makeStyles({
  root: { position: 'relative', display: 'flex', height: '100%' },
  list: { flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL}`,
    padding: tokens.spacingHorizontalL,
  },
  search: { flexGrow: 1, minWidth: 'min(240px, 100%)', maxWidth: '480px' },
  // Fluent draws it at the size of its icon, small for a finger.
  clear: { width: '40px', height: '38px', alignItems: 'center', justifyContent: 'center', marginRight: `calc(-1 * ${tokens.spacingHorizontalMNudge})` },
  count: { color: tokens.colorNeutralForeground3 },
  rows: { flexGrow: 1, minHeight: 0, overflowY: 'auto', padding: `0 ${tokens.spacingHorizontalL}`, outlineStyle: 'none' },
  waiting: { opacity: 0.6 },
  header: { position: 'sticky', top: 0, zIndex: 1, backgroundColor: tokens.colorNeutralBackground2 },
  emailColumn: { width: '40%' },
  stateColumn: { width: '110px' },
  row: { cursor: 'pointer' },
  open: { backgroundColor: tokens.colorNeutralBackground1Selected },
  ellipsis: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  name: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold, textDecorationLine: 'none', ':hover': { textDecorationLine: 'underline' } },
  cards: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  card: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    gap: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalM}`,
    alignItems: 'center',
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    textDecorationLine: 'none',
  },
  email: { gridColumn: '1 / -1', color: tokens.colorNeutralForeground2 },
  pages: { display: 'flex', gap: tokens.spacingHorizontalS, padding: tokens.spacingHorizontalM, justifyContent: 'center' },
  record: { width: '420px', flexShrink: 0, borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}` },
  recordAlone: { position: 'absolute', inset: 0, zIndex: 2, width: 'auto', borderLeftStyle: 'none' },
});

/**
 * The accounts, a page at a time, and the record of the one that is open. The address holds it all: `people/{id}` is a
 * record, `search` what is looked for, `after` where the page starts, as the last one said.
 */
export function People() {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { '*': open = '' } = useParams();
  const [root, width] = useWidth();
  const [list, listWidth] = useWidth();
  const rows = useRef<HTMLDivElement>(null);
  const record = useRef<HTMLElement>(null);

  const search = params.get('search') ?? '';
  const after = params.get('after') ?? '';
  const page = useLoad(JSON.stringify([search.trim(), after]), async (signal) => ({
    ...(await listAccounts(api, { search: search.trim(), after }, signal)),
    at: JSON.stringify([search.trim(), after]),
  }));

  const alone = width !== null && width < SIDE_BY_SIDE;
  const to = (id: string): To => ({ pathname: id ? `/people/${id}` : '/people', search: location.search });
  const pageAt = (token: string): To => ({ pathname: location.pathname, search: addressOf(search, token) });
  const close = () => void navigate(to(''));

  // Another page starts at its top; the same one read again, after a gesture, stays where it is.
  const shown = page.data;
  const shownAt = shown?.at;
  useEffect(() => {
    rows.current?.scrollTo({ top: 0 });
  }, [shownAt]);

  // The record takes the focus when it opens, and gives it back to its row, or to the list that no longer has it.
  const lastOpen = useRef(open);
  useEffect(() => {
    if (lastOpen.current !== open) {
      const row = rows.current?.querySelector<HTMLElement>(`[data-person="${CSS.escape(lastOpen.current)}"]`);
      const focused = open ? record.current : (row ?? rows.current);
      focused?.focus();
      lastOpen.current = open;
    }
  }, [open]);

  const paged = (location.state as { paged?: boolean } | null)?.paged === true;
  const next = shown?.continuationToken;

  return (
    <div ref={root} className={styles.root}>
      <section ref={list} className={styles.list} inert={alone && open !== ''} aria-label={texts.people}>
        <div className={styles.toolbar}>
          <Title2 as="h1">{texts.people}</Title2>
          <SearchOf
            className={styles.search}
            search={search}
            onSearch={(wanted) => void navigate({ pathname: location.pathname, search: addressOf(wanted, '') }, { replace: search !== '' && wanted !== '' })}
          />
          <Text role="status" className={styles.count}>{shown && !page.loading && !page.error ? countOf(texts, search.trim(), after, shown) : ''}</Text>
          {rights.allowed.includes('users.create') && <Button size="large" icon={<PersonAdd24Regular />} onClick={() => setAdding(true)}>{texts.add}</Button>}
        </div>
        <div ref={rows} tabIndex={-1} className={mergeClasses(styles.rows, page.loading && shown !== undefined && styles.waiting)} aria-busy={page.loading}>
          {page.error ? (
            <Refusal error={page.error} onAgain={page.again} start={pageAt('')} />
          ) : !shown ? (
            <Spinner label={texts.loading} />
          ) : shown.items.length === 0 ? (
            <Notice title={texts.nobodyTitle} body={texts.nobodyBody} />
          ) : listWidth !== null && listWidth < AS_TABLE ? (
            <Cards accounts={shown.items} open={open} to={to} />
          ) : (
            <Rows accounts={shown.items} open={open} to={to} width={listWidth ?? 0} />
          )}
        </div>
        {(after || next) && !page.error && (
          <nav className={styles.pages} aria-label={texts.pages}>
            {after && (
              <Button size="large" onClick={() => (paged ? void navigate(-1) : void navigate(pageAt('')))}>
                {paged ? texts.previousPage : texts.firstPage}
              </Button>
            )}
            {next && (
              <Button size="large" disabledFocusable={page.loading} onClick={() => void navigate(pageAt(next), { state: { paged: true } })}>
                {texts.nextPage}
              </Button>
            )}
          </nav>
        )}
      </section>
      {open && (
        <Person key={open} ref={record} id={open} alone={alone} onClose={close} onChanged={page.again} className={mergeClasses(styles.record, alone && styles.recordAlone)} />
      )}
      {adding && (
        <NewPerson
          onClose={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            page.again();
            void navigate(to(id));
          }}
        />
      )}
    </div>
  );
}

function addressOf(search: string, after: string): string {
  const params = new URLSearchParams();
  if (search) {
    params.set('search', search);
  }
  if (after) {
    params.set('after', after);
  }
  return params.toString();
}

/** How many there are: known without a search only, a count of what a search finds reading all of it. */
function countOf(texts: Texts, search: string, after: string, page: { items: Account[]; totalCount: number; continuationToken: string | null }): string {
  if (!search) {
    return texts.accountCount(page.totalCount);
  }
  if (after || page.items.length === 0) {
    return '';
  }
  return page.continuationToken ? texts.foundMoreThan(PAGE_SIZE) : texts.found(page.items.length);
}

/** The search, in the address once the person stops typing. */
function SearchOf({ search, onSearch, className }: { search: string; onSearch: (wanted: string) => void; className: string }) {
  const styles = useStyles();
  const texts = useTexts();
  // What is typed over an address, until that address says something else: the way back of the browser, for one.
  const [draft, setDraft] = useState({ text: search, over: search });
  const text = search === draft.over || search === draft.text ? draft.text : search;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const send = (wanted: string) => {
    clearTimeout(timer.current);
    if (wanted !== search) {
      onSearch(wanted);
    }
  };

  return (
    <SearchBox
      className={className}
      size="large"
      value={text}
      maxLength={SEARCH_LENGTH}
      placeholder={texts.searchPeople}
      aria-label={texts.searchPeople}
      dismiss={{ className: styles.clear, 'aria-label': texts.clearSearch }}
      onChange={(_, { value }) => {
        setDraft({ text: value, over: search });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => send(value), TYPING_MS);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          send(text);
        }
      }}
    />
  );
}

type ListProps = { accounts: Account[]; open: string; to: (id: string) => To };

function Rows({ accounts, open, to, width }: ListProps & { width: number }) {
  const styles = useStyles();
  const texts = useTexts();
  const navigate = useNavigate();
  const withSignIn = width >= 760;
  const withSecondFactor = width >= 940;
  return (
    <Table aria-label={texts.people}>
      <TableHeader className={styles.header}>
        <TableRow>
          <TableHeaderCell>{texts.name}</TableHeaderCell>
          <TableHeaderCell className={styles.emailColumn}>{texts.email}</TableHeaderCell>
          <TableHeaderCell className={styles.stateColumn}>{texts.state}</TableHeaderCell>
          {withSecondFactor && <TableHeaderCell>{texts.secondFactor}</TableHeaderCell>}
          {withSignIn && <TableHeaderCell>{texts.lastSignIn}</TableHeaderCell>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {accounts.map((account) => {
          const id = account.userUniqueId;
          return (
            <TableRow
              key={id}
              className={mergeClasses(styles.row, id === open && styles.open)}
              onClick={(event: MouseEvent<HTMLElement>) => {
                // The name is the link; the rest of the row follows it, unless its text is being selected.
                if (!(event.target as HTMLElement).closest('a') && !window.getSelection()?.toString()) {
                  void navigate(to(id));
                }
              }}
            >
              <TableCell className={styles.ellipsis}>
                <Link to={to(id)} data-person={id} className={styles.name} aria-current={id === open || undefined} title={account.displayName}>{account.displayName}</Link>
              </TableCell>
              <TableCell className={styles.ellipsis} title={account.email}>{account.email}</TableCell>
              <TableCell><AccountBadge account={account} /></TableCell>
              {withSecondFactor && <TableCell>{account.mfaEnabled ? texts.enabled : texts.notEnabled}</TableCell>}
              {withSignIn && <TableCell className={styles.ellipsis}>{account.lastLogin ? texts.dateTime(account.lastLogin) : texts.never}</TableCell>}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Cards({ accounts, open, to }: ListProps) {
  const styles = useStyles();
  return (
    <ul className={styles.cards}>
      {accounts.map((account) => (
        <li key={account.userUniqueId}>
          <Link
            to={to(account.userUniqueId)}
            data-person={account.userUniqueId}
            className={mergeClasses(styles.card, account.userUniqueId === open && styles.open)}
            aria-current={account.userUniqueId === open || undefined}
          >
            <Text weight="semibold" className={styles.ellipsis}>{account.displayName}</Text>
            <AccountBadge account={account} />
            <Text size={200} className={mergeClasses(styles.email, styles.ellipsis)}>{account.email}</Text>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Refusal({ error, onAgain, start }: { error: Error; onAgain: () => void; start: To }) {
  const texts = useTexts();
  const navigate = useNavigate();
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'Search.Invalid') {
    return <Notice title={texts.searchTooLongTitle} body={texts.searchTooLongBody} />;
  }
  if (code === 'ContinuationToken.Invalid') {
    return (
      <Notice title={texts.pageLostTitle} body={texts.pageLostBody}>
        <Button appearance="primary" onClick={() => void navigate(start, { replace: true })}>{texts.firstPage}</Button>
      </Notice>
    );
  }
  return (
    <Notice title={texts.notReadTitle} body={texts.unavailableBody} detail={error.message}>
      <Button appearance="primary" onClick={onAgain}>{texts.retry}</Button>
    </Notice>
  );
}
