import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Spinner, Textarea, makeStyles, tokens } from '@fluentui/react-components';
import { useRef, useState } from 'react';
import { useAdministration } from './administration';
import { linkTo } from './invitation';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({
  content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  link: { '& textarea': { fontFamily: tokens.fontFamilyMonospace, wordBreak: 'break-all' } },
});

/** The link of an invitation its author hands over: shown this once, so neither Escape nor a click beside the dialog loses it. */
export function HandedLink({ email, token, collect, onClose }: { email: string; onClose: () => void } & ({ token: string; collect?: never } | { token?: never; collect: () => Promise<string> })) {
  const styles = useStyles();
  const texts = useTexts();
  const { invitationUrl } = useAdministration();
  const [link, setLink] = useState(token === undefined ? '' : linkTo(invitationUrl, token));
  const [copied, setCopied] = useState<boolean | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { run, running, error } = useAction(async () => {
    if (collect) {
      setLink(linkTo(invitationUrl, await collect()));
    }
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      field.current?.select();
      setCopied(false);
    }
  };

  return (
    <Dialog open onOpenChange={(_, { open }) => { if (!open && !running && !link) onClose(); }}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{texts.linkTitle(email)}</DialogTitle>
          <DialogContent className={styles.content}>
            {texts.linkBody}
            {link && (
              <Field label={texts.link}>
                <Textarea ref={field} className={styles.link} size="large" rows={3} readOnly value={link} onFocus={(event) => event.target.select()} />
              </Field>
            )}
            <div role="status">{copied !== null && <Said intent={copied ? 'success' : 'warning'} title={copied ? texts.linkCopied : texts.linkNotCopied} />}</div>
            {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
          </DialogContent>
          <DialogActions>
            <Button size="large" disabledFocusable={running} onClick={onClose}>{link ? texts.close : texts.cancel}</Button>
            {link ? (
              <Button appearance="primary" size="large" onClick={() => void copy()}>{texts.copyLink}</Button>
            ) : (
              <Button appearance="primary" size="large" disabledFocusable={running} icon={running ? <Spinner size="tiny" /> : undefined} onClick={() => void run()}>{texts.showLink}</Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
