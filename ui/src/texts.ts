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
  secondFactorTitle: 'Vérification en deux étapes exigée',
  secondFactorBody:
    'L’administration demande une connexion en deux étapes. L’activer sur ce compte si ce n’est pas fait, puis se reconnecter avec le code.',
  secondFactorSetUp: 'Activer la vérification',
  endedTitle: 'Session terminée',
  endedBody: 'Se reconnecter pour continuer. L’écran en cours sera rouvert.',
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
  secondFactorTitle: 'Two-step verification required',
  secondFactorBody: 'The administration requires a two-step sign-in. Enable two-step verification on this account if it is not yet, then sign in again with the code.',
  secondFactorSetUp: 'Enable verification',
  endedTitle: 'Session ended',
  endedBody: 'Sign in again to continue. The current screen will reopen.',
};

/** The texts in the language of the page, which the host chose for the request. */
export const texts: Texts = document.documentElement.lang === 'fr' ? fr : en;
