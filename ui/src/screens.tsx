import { ClipboardTaskListLtr24Filled, ClipboardTaskListLtr24Regular, Mail24Filled, Mail24Regular, People24Filled, People24Regular, PersonMail24Filled, PersonMail24Regular, bundleIcon } from '@fluentui/react-icons';
import type { ReactNode } from 'react';
import type { Rights } from './api';
import { Invitations } from './Invitations';
import { MailSending } from './MailSending';
import { People } from './People';
import { Requests } from './Requests';
import type { Texts } from './texts';

/** A screen of the administration, and the entry of the menu that opens it. */
export type Screen = {
  /** Its address under the application, a segment of its own: `people`. */
  path: string;
  title: (texts: Texts) => string;
  icon: ReactNode;
  /** What its first route asks for, as `target.name`: without it, the screen would open on a refusal. */
  operation: string;
  content: ReactNode;
};

const PeopleIcon = bundleIcon(People24Filled, People24Regular);
const InvitationsIcon = bundleIcon(PersonMail24Filled, PersonMail24Regular);
const RequestsIcon = bundleIcon(ClipboardTaskListLtr24Filled, ClipboardTaskListLtr24Regular);
const MailIcon = bundleIcon(Mail24Filled, Mail24Regular);

/** Every screen, in the order of the menu. */
export const screens: Screen[] = [
  { path: 'people', title: (texts) => texts.people, icon: <PeopleIcon />, operation: 'users.read', content: <People /> },
  { path: 'invitations', title: (texts) => texts.invitations, icon: <InvitationsIcon />, operation: 'operators.read', content: <Invitations /> },
  { path: 'requests', title: (texts) => texts.requests, icon: <RequestsIcon />, operation: 'operators.read', content: <Requests /> },
  { path: 'mail', title: (texts) => texts.mailSending, icon: <MailIcon />, operation: 'messaging.read', content: <MailSending /> },
];

/** Whether this person opens the screen: at once, after a second factor, or not at all. */
export function accessTo(screen: Screen, rights: Rights): 'allowed' | 'awaitingSecondFactor' | 'refused' {
  if (rights.allowed.includes(screen.operation)) {
    return 'allowed';
  }
  return rights.awaitingSecondFactor.includes(screen.operation) ? 'awaitingSecondFactor' : 'refused';
}
