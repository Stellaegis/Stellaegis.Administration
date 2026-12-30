import { Text, Title2, makeStyles, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';

const useStyles = makeStyles({
  root: {
    minHeight: '100dvh',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: tokens.spacingVerticalL,
    width: '100%',
    maxWidth: '560px',
    margin: '0 auto',
    padding: tokens.spacingHorizontalL,
  },
  body: { color: tokens.colorNeutralForeground2 },
  detail: { color: tokens.colorNeutralForeground3, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalM },
});

/** A whole page saying one thing, and what to do about it. */
export function Notice({ title, body, detail, children }: { title: string; body: string; detail?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <main className={styles.root}>
      <Title2 as="h1">{title}</Title2>
      <Text className={styles.body}>{body}</Text>
      {detail && <Text className={styles.detail} size={200}>{detail}</Text>}
      <div className={styles.actions}>{children}</div>
    </main>
  );
}
