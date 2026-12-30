import { FluentProvider, createDarkTheme, createLightTheme, makeStyles } from '@fluentui/react-components';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { shadesOf } from './accent';
import { useMediaQuery } from './useMediaQuery';

/** Light or dark, or what the system of the person says. */
export type Mode = 'system' | 'light' | 'dark';

const STORED_AS = 'stellaegis.administration.mode';

const AppearanceContext = createContext<{ mode: Mode; setMode: (mode: Mode) => void } | null>(null);

const useStyles = makeStyles({ page: { minHeight: '100dvh' } });

/**
 * The theme, from the accent of the host and the mode the person chose, which their browser keeps.
 *
 * Everything drawn, menus and dialogs included, is under the class `stellaegis-administration`, where the stylesheet of
 * the host may redefine any variable of Fluent; `data-theme` on the document tells it which theme is shown.
 */
export function Appearance({ accent, children }: { accent: string; children: ReactNode }) {
  const styles = useStyles();
  const [mode, setMode] = useState(readMode);
  const systemIsDark = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode;

  const fluent = useMemo(
    () => (theme === 'dark' ? createDarkTheme(shadesOf(accent, 'dark')) : createLightTheme(shadesOf(accent, 'light'))),
    [accent, theme],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const value = useMemo(
    () => ({
      mode,
      setMode: (chosen: Mode) => {
        setMode(chosen);
        keepMode(chosen);
      },
    }),
    [mode],
  );

  return (
    <AppearanceContext value={value}>
      <FluentProvider theme={fluent} className="stellaegis-administration">
        {/* Not on the provider: Fluent gives its classes to the layer of every menu, which would then cover the page. */}
        <div className={styles.page}>{children}</div>
      </FluentProvider>
    </AppearanceContext>
  );
}

export function useAppearance() {
  const appearance = use(AppearanceContext);
  if (!appearance) {
    throw new Error('useAppearance is read under <Appearance>.');
  }
  return appearance;
}

// A browser may refuse the storage: the choice then lasts as long as the page.
function readMode(): Mode {
  try {
    const kept = window.localStorage.getItem(STORED_AS);
    return kept === 'light' || kept === 'dark' ? kept : 'system';
  } catch {
    return 'system';
  }
}

function keepMode(mode: Mode) {
  try {
    if (mode === 'system') {
      window.localStorage.removeItem(STORED_AS);
    } else {
      window.localStorage.setItem(STORED_AS, mode);
    }
  } catch {
    // Said above.
  }
}
