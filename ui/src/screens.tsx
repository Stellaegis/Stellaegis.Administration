import { People24Filled, People24Regular, bundleIcon } from '@fluentui/react-icons';
import type { ReactNode } from 'react';
import type { Rights } from './api';
import { People } from './People';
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

/** Every screen, in the order of the menu. */
export const screens: Screen[] = [
  { path: 'people', title: (texts) => texts.people, icon: <PeopleIcon />, operation: 'users.read', content: <People /> },
];

/** Whether this person opens the screen: at once, after a second factor, or not at all. */
export function accessTo(screen: Screen, rights: Rights): 'allowed' | 'awaitingSecondFactor' | 'refused' {
  if (rights.allowed.includes(screen.operation)) {
    return 'allowed';
  }
  return rights.awaitingSecondFactor.includes(screen.operation) ? 'awaitingSecondFactor' : 'refused';
}
