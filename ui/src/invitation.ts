import type { Api } from './api';

/** How the link reaches the person: the system sends it, or its author hands it over. */
export type Delivery = 'email' | 'hand';

/** An invitation to administer the platform, issued, as `GET registry/operators/invitations` answers it. */
export type Invitation = {
  invitationId: string;
  email: string;
  roles: string[];
  /** Whether the person becomes the owner of the compartment. */
  designatesOwner: boolean;
  delivery: Delivery;
  issuedAt: string;
  issuedBy: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
};

const INVITATIONS = '/registry/operators/invitations';

/** Whether the person may still accept it. */
export const isWaiting = ({ acceptedAt, revokedAt, expiresAt }: Pick<Invitation, 'acceptedAt' | 'revokedAt' | 'expiresAt'>, now: Date) =>
  !acceptedAt && !revokedAt && new Date(expiresAt) > now;

/** The invitations that may still be accepted, the newest first: the route answers the others too. */
export async function listInvitations(api: Api, signal: AbortSignal): Promise<Invitation[]> {
  const invitations = await api.get<Invitation[]>(INVITATIONS, signal);
  const now = new Date();
  return invitations.filter((invitation) => isWaiting(invitation, now));
}

/** Asks for an invitation: nothing leaves until somebody else validated it. */
export const inviteOperator = (api: Api, invitation: { email: string; roles: string[]; delivery: Delivery }) => api.post<unknown>(INVITATIONS, invitation);

/** The token of an invitation to hand over, answered this once. */
export const collectToken = async (api: Api, actId: string) => (await api.post<{ token: string }>(`${INVITATIONS}/${actId}/link`)).token;

export const withdrawInvitation = (api: Api, id: string) => api.delete(`${INVITATIONS}/${id}`);

/** The link the person opens, the same as in the mail. */
export const linkTo = (page: string, token: string) => `${page}?token=${encodeURIComponent(token)}`;
