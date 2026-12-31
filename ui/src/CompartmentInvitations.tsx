import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Text, makeStyles, tokens } from '@fluentui/react-components';
import { useAdministration } from './administration';
import { cancelInvitation } from './registry';
import type { Invitation } from './invitation';
import { refusalIn } from './refusal';
import { Said } from './Said';
import { useTexts } from './texts';
import { useAction } from './useAction';

const useStyles = makeStyles({
  content: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  list: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  invitation: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, overflowWrap: 'anywhere' },
  muted: { color: tokens.colorNeutralForeground2 },
});

/** Who is invited to a compartment and has not accepted yet. */
export function CompartmentInvitations({ invitations, titleOf, onDone, onClose }: { invitations: Invitation[]; titleOf: (role: string) => string; onDone: () => void; onClose: () => void }) {
  const styles = useStyles();
  const texts = useTexts();
  const { api, rights } = useAdministration();
  const { run, running, error } = useAction(async (id: string) => {
    await cancelInvitation(api, id);
    onDone();
  });
  return (
    <Dialog open onOpenChange={(_, { open }) => { if (!open && !running) onClose(); }}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{texts.invitations}</DialogTitle>
          <DialogContent className={styles.content}>
            <ul className={styles.list}>
              {invitations.map(({ invitationId, email, roles, designatesOwner, delivery, issuedAt, expiresAt }) => (
                <li key={invitationId} className={styles.invitation}>
                  <Text weight="semibold">{email}</Text>
                  <Text>{[...(designatesOwner ? [texts.owner] : []), ...roles.map(titleOf)].join(', ') || texts.noRole}</Text>
                  <Text className={styles.muted}>{texts.invitationIssued(delivery, null, texts.dateTime(issuedAt), texts.dateTime(expiresAt))}</Text>
                  {rights.allowed.includes('invitations.cancel') && (
                    <div><Button size="large" disabledFocusable={running} aria-label={texts.withdrawInvitationOf(email)} onClick={() => void run(invitationId)}>{texts.withdrawInvitation}</Button></div>
                  )}
                </li>
              ))}
            </ul>
            {error && <Said intent="error" title={texts.notDone}>{refusalIn(error, texts.refusals)}</Said>}
          </DialogContent>
          <DialogActions>
            <Button size="large" disabledFocusable={running} onClick={onClose}>{texts.close}</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
