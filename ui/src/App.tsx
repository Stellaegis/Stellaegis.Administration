import { FluentProvider, Title1, makeStyles, tokens, webLightTheme } from '@fluentui/react-components';
import type { Host } from './host';

const useStyles = makeStyles({
  root: {
    minHeight: '100dvh',
    padding: tokens.spacingHorizontalL,
    boxSizing: 'border-box',
  },
});

export function App({ host }: { host: Host }) {
  const styles = useStyles();
  return (
    <FluentProvider theme={webLightTheme} className={styles.root} data-base-path={host.basePath}>
      <Title1 as="h1">Administration</Title1>
    </FluentProvider>
  );
}
