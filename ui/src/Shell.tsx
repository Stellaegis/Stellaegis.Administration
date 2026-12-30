import {
  Avatar,
  Button,
  Divider,
  Menu,
  MenuGroup,
  MenuGroupHeader,
  MenuItem,
  MenuItemLink,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  NavDrawer,
  NavDrawerBody,
  NavDrawerHeader,
  NavItem,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
  useRestoreFocusTarget,
} from '@fluentui/react-components';
import { Dismiss24Regular, Navigation24Regular, Person20Regular, SignOut20Regular } from '@fluentui/react-icons';
import type { User } from 'oidc-client-ts';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useHref, useLinkClickHandler, useLocation } from 'react-router';
import { useAppearance, type Mode } from './Appearance';
import { Boundary } from './Boundary';
import type { Host } from './host';
import { NoticeScreen } from './Notice';
import type { Screen } from './screens';
import type { Session } from './session';
import { useTexts } from './texts';
import { NARROW, useMediaQuery } from './useMediaQuery';

const useStyles = makeStyles({
  root: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'auto minmax(0, 1fr)', height: '100dvh' },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: '48px',
    padding: `0 ${tokens.spacingHorizontalM}`,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
    minHeight: '40px',
    marginRight: 'auto',
    color: tokens.colorNeutralForeground1,
    textDecorationLine: 'none',
  },
  logo: { height: '28px', maxWidth: '120px', flexShrink: 0 },
  ellipsis: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  product: { color: tokens.colorNeutralForeground3 },
  person: { height: '40px', minWidth: 0, maxWidth: '260px', flexShrink: 0, fontWeight: tokens.fontWeightRegular },
  personNarrow: { minWidth: '40px', padding: 0 },
  whoIs: { display: 'flex', flexDirection: 'column', padding: tokens.spacingHorizontalS, overflowWrap: 'anywhere' },
  popover: { maxWidth: '320px' },
  choice: { minHeight: '40px', alignItems: 'center' },
  muted: { color: tokens.colorNeutralForeground3 },
  body: { display: 'flex', minHeight: 0 },
  menu: { width: '240px', flexShrink: 0 },
  menuNarrow: { width: 'min(320px, 85vw)' },
  menuBody: { paddingTop: tokens.spacingVerticalM },
  main: {
    flexGrow: 1,
    minWidth: 0,
    overflowY: 'auto',
    backgroundColor: tokens.colorNeutralBackground2,
    outlineStyle: 'none',
  },
});

type ShellProps = {
  host: Host;
  session: Session;
  user: User;
  /** The screens this person opens, the only ones the menu names. */
  screens: Screen[];
  children: ReactNode;
};

/** What stays around every screen: the brand of the host, the menu, the person. */
export function Shell({ host, session, user, screens, children }: ShellProps) {
  const styles = useStyles();
  const texts = useTexts();
  const narrow = useMediaQuery(NARROW);
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const focusedAfterMenu = useRestoreFocusTarget();
  const main = useRef<HTMLElement>(null);

  const segment = pathname.split('/')[1] ?? '';
  const current = screens.find((screen) => screen.path === segment);
  const title = current?.title(texts);
  useEffect(() => {
    document.title = [title, host.applicationName ?? texts.administration].filter(Boolean).join(' – ');
  }, [title, host.applicationName, texts]);

  // A screen that opens takes the focus the menu had, for a keyboard or a screen reader to go on from there; not the
  // first one, nor a move within the same screen.
  const shown = useRef(segment);
  useEffect(() => {
    if (shown.current !== segment) {
      shown.current = segment;
      main.current?.focus();
    }
  }, [segment]);

  const entries = screens.map((screen) => <Entry key={screen.path} screen={screen} onOpen={() => setMenuOpen(false)} />);

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        {narrow && (
          <Button
            {...focusedAfterMenu}
            appearance="subtle"
            size="large"
            icon={<Navigation24Regular />}
            aria-label={texts.menu}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          />
        )}
        <Link to="/" className={styles.brand}>
          {host.logoUrl && <img className={styles.logo} src={host.logoUrl} alt="" />}
          {host.applicationName && <Text weight="semibold" className={styles.ellipsis}>{host.applicationName}</Text>}
          <Text className={mergeClasses(styles.ellipsis, host.applicationName ? styles.product : undefined)}>{texts.administration}</Text>
        </Link>
        <PersonMenu session={session} user={user} narrow={narrow} />
      </header>
      <div className={styles.body}>
        {narrow ? (
          <NavDrawer
            type="overlay"
            open={menuOpen}
            onOpenChange={(_, { open }) => setMenuOpen(open)}
            selectedValue={current?.path ?? ''}
            className={styles.menuNarrow}
            role="dialog"
            aria-label={texts.menu}
          >
            <NavDrawerHeader>
              <Button appearance="subtle" size="large" icon={<Dismiss24Regular />} aria-label={texts.closeMenu} onClick={() => setMenuOpen(false)} />
            </NavDrawerHeader>
            <NavDrawerBody>
              <nav aria-label={texts.administration}>{entries}</nav>
            </NavDrawerBody>
          </NavDrawer>
        ) : (
          <NavDrawer type="inline" open separator selectedValue={current?.path ?? ''} className={styles.menu} aria-label={texts.administration}>
            <NavDrawerBody className={styles.menuBody}>{entries}</NavDrawerBody>
          </NavDrawer>
        )}
        <main ref={main} tabIndex={-1} className={styles.main}>
          <Boundary
            key={segment}
            fallback={
              <NoticeScreen title={texts.brokenTitle} body={texts.brokenBody}>
                <Button appearance="primary" onClick={() => window.location.reload()}>{texts.reload}</Button>
              </NoticeScreen>
            }
          >
            {children}
          </Boundary>
        </main>
      </div>
    </div>
  );
}

/** A link, so that a screen opens in another tab as any page does. */
function Entry({ screen, onOpen }: { screen: Screen; onOpen: () => void }) {
  const texts = useTexts();
  const to = `/${screen.path}`;
  const follow = useLinkClickHandler(to);
  return (
    <NavItem
      value={screen.path}
      href={useHref(to)}
      icon={<>{screen.icon}</>}
      onClick={(event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
        follow(event as MouseEvent<HTMLAnchorElement>);
        if (event.defaultPrevented) {
          onOpen();
        }
      }}
    >
      {screen.title(texts)}
    </NavItem>
  );
}

function PersonMenu({ session, user, narrow }: { session: Session; user: User; narrow: boolean }) {
  const styles = useStyles();
  const texts = useTexts();
  const { mode, setMode } = useAppearance();
  const { name, email } = user.profile;
  const called = name || email || '';

  return (
    <Menu checkedValues={{ mode: [mode] }} onCheckedValueChange={(_, { checkedItems }) => setMode(checkedItems[0] as Mode)}>
      <MenuTrigger disableButtonEnhancement>
        <Button
          appearance="subtle"
          size="large"
          className={mergeClasses(styles.person, narrow && styles.personNarrow)}
          icon={<Avatar name={called} size={28} color="brand" aria-hidden />}
          aria-label={called ? `${texts.account}, ${called}` : texts.account}
        >
          {!narrow && <Text className={styles.ellipsis}>{called}</Text>}
        </Button>
      </MenuTrigger>
      <MenuPopover className={styles.popover}>
        <div className={styles.whoIs}>
          <Text weight="semibold">{called}</Text>
          {email && email !== called && <Text size={200} className={styles.muted}>{email}</Text>}
        </div>
        <Divider />
        <MenuList>
          <MenuItemLink className={styles.choice} href={session.accountUrl} target="_blank" rel="noopener" icon={<Person20Regular />}>
            {texts.manageAccount}
          </MenuItemLink>
          <MenuGroup>
            <MenuGroupHeader>{texts.appearance}</MenuGroupHeader>
            <MenuItemRadio className={styles.choice} name="mode" value="system">{texts.appearanceSystem}</MenuItemRadio>
            <MenuItemRadio className={styles.choice} name="mode" value="light">{texts.appearanceLight}</MenuItemRadio>
            <MenuItemRadio className={styles.choice} name="mode" value="dark">{texts.appearanceDark}</MenuItemRadio>
          </MenuGroup>
          <Divider />
          <MenuItem className={styles.choice} icon={<SignOut20Regular />} onClick={() => void session.signOut()}>{texts.signOut}</MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
