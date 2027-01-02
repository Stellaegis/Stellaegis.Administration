import { createContext, use } from 'react';
import type { Api, Rights } from './api';

/** What every screen works with. */
export type Administration = {
  api: Api;
  rights: Rights;
  /** The person signed in, as the registry knows them: the `sub` of their tokens. */
  subject: string;
  /** The address of the person signed in, when the issuer gave it. */
  email: string | undefined;
  /** The page of the accounts that accepts an invitation, without its token. */
  invitationUrl: string;
  /** Whether an invitation may be handed over rather than sent. */
  handDelivery: boolean;
  /** Leaves for the login page, asked again though the session is open, to come back to this screen: `/requests`. */
  signInAgain: (to: string) => Promise<never>;
  /** Asks for the login again in a window beside, and keeps this screen with what was typed. From a click. */
  signInBeside: () => Promise<void>;
  /** The issuer no longer renews the session: says so over the screen, which stays. */
  sessionEnded: () => void;
  /** A route refused what the menu offered: the rights are read again. */
  rightsChanged: () => void;
};

export const AdministrationContext = createContext<Administration | null>(null);

export function useAdministration(): Administration {
  const administration = use(AdministrationContext);
  if (!administration) {
    throw new Error('useAdministration is read under the shell.');
  }
  return administration;
}
