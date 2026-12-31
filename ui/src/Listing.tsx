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
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ArrowLeft24Regular, Dismiss24Regular } from '@fluentui/react-icons';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams, type To } from 'react-router';
import { ApiError } from './api';
import { Notice } from './Notice';
import { PAGE_SIZE, SEARCH_LENGTH, type Page, type Wanted } from './page';
import { useTexts } from './texts';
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
  // A heading that takes most of a small screen scrolls away with the rows.
  whole: { overflowY: 'auto' },
  within: { flexShrink: 0, overflowY: 'visible' },
  waiting: { opacity: 0.6 },
  header: { position: 'sticky', top: 0, zIndex: 1, backgroundColor: tokens.colorNeutralBackground2 },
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
  detail: { gridColumn: '1 / -1', color: tokens.colorNeutralForeground2 },
  pages: { display: 'flex', gap: tokens.spacingHorizontalS, padding: tokens.spacingHorizontalM, justifyContent: 'center' },
  record: {
    boxSizing: 'border-box',
    width: '420px',
    flexShrink: 0,
    overflowY: 'auto',
    padding: tokens.spacingHorizontalL,
    borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    outlineStyle: 'none',
  },
  recordAlone: { position: 'absolute', inset: 0, zIndex: 2, width: 'auto', borderLeftStyle: 'none' },
  bar: { display: 'flex', justifyContent: 'flex-end' },
  barAlone: { justifyContent: 'flex-start' },
});

/** A column after the name. A text is cut at its width, and said whole where it is pointed at. */
export type Column<T> = {
  title: string;
  value: (item: T) => ReactNode;
  className?: string;
  /** The width of the list from which there is room for it. */
  from?: number;
};

type ListingProps<T> = {
  /** What the list holds: the people, the members. */
  label: string;
  /** What stands above the search: a title, or what the list belongs to. */
  heading: ReactNode;
  /** Whether that is more than a line. */
  tallHeading?: boolean;
  /** The address of the list; that of an item follows it. */
  path: string;
  /** The item that is open beside the list, when its record is shown there. */
  open?: string;
  searchLabel: string;
  read: (wanted: Wanted, signal: AbortSignal) => Promise<Page<T>>;
  /** Counts what was done elsewhere than in the list: it is read again. */
  version?: number;
  identify: (item: T) => { id: string; name: string };
  columns: Column<T>[];
  /** Under the name, on a small screen, and beside it. */
  card: (item: T) => { detail: ReactNode; badge?: ReactNode };
  count: (total: number) => string;
  nothing: { title: string; body: string };
  /** The buttons beside the search. */
  actions?: (list: { again: () => void; open: (id: string) => void }) => ReactNode;
  /** The record of an item, for a screen reader, and what it holds; `onChanged` reads the list again. */
  recordLabel?: string;
  record?: (id: string, onChanged: () => void) => ReactNode;
};

/**
 * A list a page at a time, its search, and the record of the item that is open. The address holds it all: `{path}/{id}` is a
 * record, `search` what is looked for, `after` where the page starts. A list without a record opens a screen of its own, which
 * comes back to the list as it was, by `from`.
 */
export function Listing<T>({ label, heading, tallHeading, path, open = '', searchLabel, read, version = 0, identify, columns, card, count, nothing, actions, recordLabel, record }: ListingProps<T>) {
  const styles = useStyles();
  const texts = useTexts();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [root, width] = useWidth();
  const [list, listWidth] = useWidth();
  const rows = useRef<HTMLDivElement>(null);
  const opened = useRef<HTMLElement>(null);

  const search = params.get('search') ?? '';
  const after = params.get('after') ?? '';
  const at = JSON.stringify([path, search.trim(), after]);
  const page = useLoad(`${version} ${at}`, async (signal) => ({ ...(await read({ search: search.trim(), after }, signal)), at }));

  const alone = width !== null && width < SIDE_BY_SIDE;
  const small = listWidth !== null && listWidth < AS_TABLE;
  const to = (id: string): To => ({ pathname: id ? `${path}/${encodeURIComponent(id)}` : path, search: record ? location.search : '' });
  const state = record ? undefined : { from: location.search };
  const go = (id: string) => void navigate(to(id), { state });
  const pageAt = (token: string): To => ({ pathname: location.pathname, search: addressOf(search, token) });

  // Another page starts at its top; the same one read again, after a gesture, stays where it is.
  const shown = page.data;
  const shownAt = shown?.at;
  useEffect(() => {
    rows.current?.scrollTo({ top: 0 });
    rows.current?.parentElement?.scrollTo({ top: 0 });
  }, [shownAt]);

  // The record takes the focus when it opens, and gives it back to its row, or to the list that no longer has it.
  const lastOpen = useRef(open);
  useEffect(() => {
    if (lastOpen.current !== open) {
      const row = rows.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(lastOpen.current)}"]`);
      const focused = open ? opened.current : (row ?? rows.current);
      focused?.focus();
      lastOpen.current = open;
    }
  }, [open]);

  const paged = (location.state as { paged?: boolean } | null)?.paged === true;
  const next = shown?.continuationToken;
  const link = (item: T, className: string, children: ReactNode) => {
    const { id, name } = identify(item);
    return <Link to={to(id)} state={state} data-item={id} className={className} aria-current={id === open || undefined} title={name}>{children}</Link>;
  };

  let content;
  if (page.error) {
    content = <Refusal error={page.error} onAgain={page.again} start={pageAt('')} />;
  } else if (!shown) {
    content = <Spinner label={texts.loading} />;
  } else if (shown.items.length === 0) {
    content = <Notice title={nothing.title} body={nothing.body} />;
  } else if (small) {
    content = (
      <ul className={styles.cards}>
        {shown.items.map((item) => {
          const { id, name } = identify(item);
          const { detail, badge } = card(item);
          return (
            <li key={id}>
              {link(item, mergeClasses(styles.card, id === open && styles.open), (
                <>
                  <Text weight="semibold" className={styles.ellipsis}>{name}</Text>
                  {badge ?? <span />}
                  <Text size={200} className={mergeClasses(styles.detail, styles.ellipsis)}>{detail}</Text>
                </>
              ))}
            </li>
          );
        })}
      </ul>
    );
  } else {
    const drawn = columns.filter(({ from = 0 }) => (listWidth ?? 0) >= from);
    content = (
      <Table aria-label={label}>
        <TableHeader className={styles.header}>
          <TableRow>
            <TableHeaderCell>{texts.name}</TableHeaderCell>
            {drawn.map(({ title, className }) => <TableHeaderCell key={title} className={className}>{title}</TableHeaderCell>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.items.map((item) => {
            const { id, name } = identify(item);
            return (
              <TableRow
                key={id}
                className={mergeClasses(styles.row, id === open && styles.open)}
                onClick={(event: MouseEvent<HTMLElement>) => {
                  // The name is the link; the rest of the row follows it, unless its text is being selected.
                  if (!(event.target as HTMLElement).closest('a') && !window.getSelection()?.toString()) {
                    go(id);
                  }
                }}
              >
                <TableCell className={styles.ellipsis}>{link(item, styles.name, name)}</TableCell>
                {drawn.map(({ title, value }) => {
                  const drawnValue = value(item);
                  return typeof drawnValue === 'string'
                    ? <TableCell key={title} className={styles.ellipsis} title={drawnValue}>{drawnValue}</TableCell>
                    : <TableCell key={title}>{drawnValue}</TableCell>;
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  // How many there are: known without a search only, a count of what a search finds reading all of it.
  let counted = '';
  if (shown && !page.loading && !page.error) {
    if (!search.trim()) {
      counted = count(shown.totalCount);
    } else if (!after && shown.items.length > 0) {
      counted = next ? texts.foundMoreThan(PAGE_SIZE) : texts.found(shown.items.length);
    }
  }

  const scrolls = tallHeading && small;
  return (
    <div ref={root} className={styles.root}>
      <section ref={list} className={mergeClasses(styles.list, scrolls && styles.whole)} inert={alone && open !== ''} aria-label={label}>
        <div className={styles.toolbar}>
          {heading}
          <SearchOf
            className={styles.search}
            label={searchLabel}
            search={search}
            onSearch={(wanted) => void navigate({ pathname: location.pathname, search: addressOf(wanted, '') }, { replace: search !== '' && wanted !== '' })}
          />
          <Text role="status" className={styles.count}>{counted}</Text>
          {actions?.({ again: page.again, open: go })}
        </div>
        <div ref={rows} tabIndex={-1} className={mergeClasses(styles.rows, scrolls && styles.within, page.loading && shown !== undefined && styles.waiting)} aria-busy={page.loading}>
          {content}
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
      {open && record && (
        <section
          key={open}
          ref={opened}
          tabIndex={-1}
          className={mergeClasses(styles.record, alone && styles.recordAlone)}
          aria-label={recordLabel}
          onKeyDown={(event) => {
            // Not the Escape of a menu or a dialog opened from here, which React hands over too.
            if (event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) {
              go('');
            }
          }}
        >
          <div className={mergeClasses(styles.bar, alone && styles.barAlone)}>
            {alone ? (
              <Button appearance="subtle" size="large" icon={<ArrowLeft24Regular />} onClick={() => go('')}>{label}</Button>
            ) : (
              <Button appearance="subtle" size="large" icon={<Dismiss24Regular />} aria-label={texts.close} onClick={() => go('')} />
            )}
          </div>
          {record(open, page.again)}
        </section>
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

/** The search, in the address once the person stops typing. */
function SearchOf({ search, label, onSearch, className }: { search: string; label: string; onSearch: (wanted: string) => void; className: string }) {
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
      placeholder={label}
      aria-label={label}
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
