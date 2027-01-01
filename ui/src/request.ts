import type { RoleDefinition } from './roles';

/** An act that takes effect once somebody else validated it, as `GET registry/validations` answers it. */
export type Request = {
  actId: string;
  kind: 'platform_role' | 'role_definition' | 'ownership_rescue' | 'hand_delivery' | 'operator_invitation';
  subject: string | null;
  role: string | null;
  compartment: string | null;
  proposedAt: string;
  proposedBy: string;
  expiresAt: string;
  validatedBy: string | null;
  rejectedBy: string | null;
  /** When its author spent it, once validated: the link of an invitation collected. */
  consumedAt: string | null;
  /** What the role would be. */
  definition: RoleDefinition | null;
  /** Who would be invited to administer the platform. */
  invitation: { email: string; roles: string[]; delivery: 'email' | 'hand' } | null;
  /** Whether its author, reading it, validates it themselves once signed in again: nobody else can. A registry before 8.3 does not say. */
  mayValidateAlone?: boolean | null;
};

/** Whether the screen can say all of what a request would do: nobody agrees to what they cannot read. */
export function isReadable({ kind, definition, invitation }: Pick<Request, 'kind' | 'definition' | 'invitation'>): boolean {
  switch (kind) {
    case 'role_definition': return definition !== null;
    case 'operator_invitation': return invitation !== null;
    case 'platform_role':
    case 'ownership_rescue':
    case 'hand_delivery': return true;
    // A registry newer than these screens.
    default: return false;
  }
}

export const isOpen = (request: Request, now: Date) => !request.validatedBy && !request.rejectedBy && new Date(request.expiresAt) > now;

/** Whether it is an invitation agreed to, whose author has yet to collect the link and hand it over. */
export const isToCollect = ({ invitation, validatedBy, rejectedBy, consumedAt, expiresAt }: Request, now: Date) =>
  invitation?.delivery === 'hand' && !!validatedBy && !rejectedBy && !consumedAt && new Date(expiresAt) > now;
