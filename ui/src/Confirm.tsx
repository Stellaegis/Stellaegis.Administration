import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({ content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } });

/** What is about to be done, in full, before it is. */
export type Question = { title: string; body: string; action: string; act: () => Promise<void> };

/** Asks, does it, and closes; a refusal is said in the dialog, which stays. Its buttons keep the focus: Escape is heard there. */
export function Confirm({ question, onClose }: { question: Question; onClose: () => void }) {
  const styles = useStyles();
  const texts = useTexts();
  const { run, running, error } = useAction(async () => {
    await question.act();
    onClose();
  });
  return (
    <Dialog open onOpenChange={(_, { open }) => { if (!open && !running) onClose(); }}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{question.title}</DialogTitle>
          <DialogContent className={styles.content}>
            {question.body}
            {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
          </DialogContent>
          <DialogActions>
            <Button size="large" disabledFocusable={running} onClick={onClose}>{texts.cancel}</Button>
            <Button appearance="primary" size="large" disabledFocusable={running} icon={running ? <Spinner size="tiny" /> : undefined} onClick={() => void run()}>{question.action}</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
