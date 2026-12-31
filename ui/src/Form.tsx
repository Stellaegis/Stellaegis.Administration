import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({ fields: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } });

type FormProps = {
  title: string;
  action: string;
  complete: boolean;
  submit: () => Promise<void>;
  onClose: () => void;
  children: (running: boolean) => ReactNode;
};

/** A few fields in a dialog, sent once complete; a refusal is said there, and what was typed stays. */
export function Form({ title, action, complete, submit, onClose, children }: FormProps) {
  const styles = useStyles();
  const texts = useTexts();
  const { run, running, error } = useAction(submit);
  return (
    <Dialog open onOpenChange={(_, { open }) => { if (!open && !running) onClose(); }}>
      <DialogSurface>
        <form
          noValidate
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            if (complete) {
              void run();
            }
          }}
        >
          <DialogBody>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent className={styles.fields}>
              {children(running)}
              {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
            </DialogContent>
            <DialogActions>
              <Button size="large" disabledFocusable={running} onClick={onClose}>{texts.cancel}</Button>
              <Button type="submit" appearance="primary" size="large" disabledFocusable={running || !complete} icon={running ? <Spinner size="tiny" /> : undefined}>{action}</Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
