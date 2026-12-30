import { createContext, use } from 'react';

const fr = {
  administration: 'Administration',
  opening: 'Connexion en cours',
  signOut: 'Se déconnecter',
  signInAgain: 'Se reconnecter',
  retry: 'Réessayer',
  failedTitle: 'Connexion impossible',
  failedBody: 'La connexion n’a pas abouti. Réessayer, ou s’adresser à un administrateur si cela se reproduit.',
  unavailableTitle: 'Administration indisponible',
  unavailableBody: 'Le service n’a pas répondu.',
  noAccessTitle: 'Aucun accès à l’administration',
  noAccessBody: 'Ce compte est bien connecté, mais il ne dispose d’aucun droit ici. Pour en obtenir, s’adresser à un administrateur.',
  noScreenAccessTitle: 'Accès refusé',
  noScreenAccessBody: 'Ce compte n’a pas le droit d’ouvrir cette page. Pour l’obtenir, s’adresser à un administrateur.',
  notFoundTitle: 'Page introuvable',
  notFoundBody: 'Aucune page ne correspond à cette adresse.',
  backToStart: 'Revenir à l’accueil',
  secondFactorTitle: 'Vérification en deux étapes exigée',
  secondFactorBody:
    'L’administration demande une connexion en deux étapes. L’activer sur ce compte si ce n’est pas fait, puis se reconnecter avec le code.',
  secondFactorSetUp: 'Activer la vérification',
  endedTitle: 'Session terminée',
  endedBody: 'Se reconnecter pour continuer. L’écran en cours sera rouvert.',
  menu: 'Menu',
  closeMenu: 'Fermer le menu',
  account: 'Compte',
  manageAccount: 'Gérer mon compte',
  appearance: 'Apparence',
  appearanceSystem: 'Selon l’appareil',
  appearanceLight: 'Claire',
  appearanceDark: 'Sombre',
  people: 'Personnes',
};

export type Texts = typeof fr;

const en: Texts = {
  administration: 'Administration',
  opening: 'Signing in',
  signOut: 'Sign out',
  signInAgain: 'Sign in again',
  retry: 'Try again',
  failedTitle: 'Sign-in failed',
  failedBody: 'The sign-in did not complete. Try again, or contact an administrator if it keeps happening.',
  unavailableTitle: 'Administration unavailable',
  unavailableBody: 'The service did not answer.',
  noAccessTitle: 'No access to the administration',
  noAccessBody: 'This account is signed in, but holds no rights here. An administrator can grant some.',
  noScreenAccessTitle: 'Access denied',
  noScreenAccessBody: 'This account may not open this page. An administrator can grant access.',
  notFoundTitle: 'Page not found',
  notFoundBody: 'No page matches this address.',
  backToStart: 'Back to the start',
  secondFactorTitle: 'Two-step verification required',
  secondFactorBody: 'The administration requires a two-step sign-in. Enable two-step verification on this account if it is not yet, then sign in again with the code.',
  secondFactorSetUp: 'Enable verification',
  endedTitle: 'Session ended',
  endedBody: 'Sign in again to continue. The current screen will reopen.',
  menu: 'Menu',
  closeMenu: 'Close the menu',
  account: 'Account',
  manageAccount: 'Manage my account',
  appearance: 'Appearance',
  appearanceSystem: 'Same as the device',
  appearanceLight: 'Light',
  appearanceDark: 'Dark',
  people: 'People',
};

const languages: Record<string, Texts> = { fr, en };

/** The first of these languages, `fr` or `fr-CA`, the application has texts for; English when there is none. */
export function languageOf(...wanted: (string | undefined)[]): string {
  return wanted.map((language) => language?.slice(0, 2).toLowerCase()).find((language) => language && language in languages) ?? 'en';
}

export const textsIn = (language: string): Texts => languages[language] ?? en;

export const TextsContext = createContext<Texts>(en);

export const useTexts = (): Texts => use(TextsContext);
