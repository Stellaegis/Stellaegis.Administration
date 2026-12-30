import { Text, Title2, makeStyles, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';

const useStyles = makeStyles({
  page: { minHeight: '100dvh', boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: tokens.spacingHorizontalL },
  screen: { padding: tokens.spacingHorizontalXL },
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    width: '100%',
    maxWidth: '560px',
    margin: '0 auto',
  },
  body: { color: tokens.colorNeutralForeground2 },
  detail: { color: tokens.colorNeutralForeground3, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalM },
});

type NoticeProps = { title: string; body: string; detail?: string; children?: ReactNode };

/** One thing said, and what to do about it. */
export function Notice({ title, body, detail, children }: NoticeProps) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <Title2 as="h1">{title}</Title2>
      <Text className={styles.body}>{body}</Text>
      {detail && <Text className={styles.detail} size={200}>{detail}</Text>}
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}

/** A notice that takes the whole page, when there is no shell to hold it. */
export function NoticePage(props: NoticeProps) {
  const styles = useStyles();
  return (
    <main className={styles.page}>
      <Notice {...props} />
    </main>
  );
}

/** A notice in the place of a screen. */
export function NoticeScreen(props: NoticeProps) {
  const styles = useStyles();
  return (
    <div className={styles.screen}>
      <Notice {...props} />
    </div>
  );
}
