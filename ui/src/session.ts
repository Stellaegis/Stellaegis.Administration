import { ErrorResponse, InMemoryWebStorage, SigninState, UserManager, WebStorageStateStore, type User } from 'oidc-client-ts';
import type { Host } from './host';

/** The session at the issuer is over, or another person's: only a new sign-in goes further. */
export class SessionEnded extends Error {}

/** What travels to the login page and back: the address to restore, and whether the login was already asked again. */
interface Way {
  address: string;
  again: boolean;
}

/** A token this close to its end is renewed before it is sent. */
const RENEW_BEFORE_SECONDS = 30;

/**
 * The person signed in, and the token their calls carry.
 *
 * The token stays in the memory of the page: a reload signs in again, which the open session of the issuer answers
 * without a page. No refresh token is asked for. The token is renewed when a call needs it and never on a timer: each
 * renewal prolongs the session at the issuer, and a timer would keep an unattended computer signed in.
 */
export class Session {
  readonly accountUrl: string;
  readonly invitationUrl: string;

  private readonly basePath: string;
  private readonly manager: UserManager;
  private renewal: Promise<User> | null = null;

  constructor(host: Host) {
    const application = window.location.origin + host.basePath;
    const authority = new URL(host.authority || '/', window.location.origin).href.replace(/\/$/, '');
    this.accountUrl = `${authority}/account`;
    this.invitationUrl = `${authority}/invitation`;
    this.basePath = host.basePath;
    this.manager = new UserManager({
      authority,
      client_id: host.clientId,
      scope: `openid profile email ${host.scope}`,
      redirect_uri: `${application}/callback`,
      silent_redirect_uri: `${application}/silent-callback`,
      // The same page: a client declared for the screens already comes back to it.
      popup_redirect_uri: `${application}/silent-callback`,
      post_logout_redirect_uri: application,
      // The back button skips the way through the issuer.
      redirectMethod: 'replace',
      automaticSilentRenew: false,
      userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
      // What must outlive the way to the login page and back, the PKCE verifier among it, is spent on return.
      stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
    });
  }

  /**
   * Back from the issuer, takes its answer and restores the address the person had asked for; otherwise leaves for the
   * issuer, and never resolves.
   *
   * A session closed from elsewhere — by an administrator, by a new password — keeps for some minutes a cookie that
   * still opens the authorization, whose code is then refused: the login is asked again, once.
   */
  async open(): Promise<User> {
    if (window.location.pathname !== `${this.basePath}/callback`) {
      return this.signIn();
    }
    const way = await this.wayBack();
    try {
      const user = await this.manager.signinRedirectCallback();
      window.history.replaceState(null, '', this.returnAddress(way?.address));
      return user;
    } catch (error) {
      if (way && !way.again && error instanceof ErrorResponse && error.error === 'invalid_grant') {
        window.history.replaceState(null, '', this.returnAddress(way.address));
        return this.signIn({ again: true });
      }
      throw error;
    }
  }

  /**
   * Leaves for the issuer, to come back to this address, or to `to`, a screen of the application; `again` asks for the login
   * even though a session is open.
   */
  async signIn({ again = false, to }: { again?: boolean; to?: string } = {}): Promise<never> {
    const { pathname, search, hash } = window.location;
    const address = to === undefined ? pathname + search + hash : this.basePath + to;
    await this.manager.signinRedirect({ state: { address, again } satisfies Way, ...(again && { prompt: 'login' }) });
    return new Promise<never>(() => {});
  }

  /**
   * Asks for the login again in a window beside this page, which stays with what was typed. Called from a click: a browser
   * opens no window otherwise. Fails when the window is refused, or closed before the end.
   */
  async signInBeside(): Promise<void> {
    const before = await this.manager.getUser();
    const user = await this.manager.signinPopup({ prompt: 'login', popupAbortOnClose: true });
    if (user.profile.sub !== before?.profile.sub) {
      // Somebody else: this page shows what the former person may see, and does not act for the new one.
      await this.manager.removeUser();
      throw new SessionEnded('Another person signed in.');
    }
  }

  async signOut(): Promise<void> {
    await this.manager.signoutRedirect();
  }

  /** The token of the next call; `renewed` when the last one was refused. */
  async token({ renewed = false } = {}): Promise<string> {
    const user = await this.manager.getUser();
    if (user && !renewed && (user.expires_in ?? 0) > RENEW_BEFORE_SECONDS) {
      return user.access_token;
    }
    // One renewal for the calls that ask at once.
    this.renewal ??= this.renew().finally(() => {
      this.renewal = null;
    });
    return (await this.renewal).access_token;
  }

  private async renew(): Promise<User> {
    try {
      const user = await this.manager.signinSilent();
      if (user) {
        return user;
      }
    } catch (error) {
      throw new SessionEnded('The issuer did not renew the session.', { cause: error });
    }
    throw new SessionEnded('The issuer did not renew the session.');
  }

  /** Read before the answer is taken, which forgets it. */
  private async wayBack(): Promise<Way | null> {
    const state = new URLSearchParams(window.location.search).get('state');
    const kept = state && (await this.manager.settings.stateStore.get(state));
    return kept ? ((await SigninState.fromStorageString(kept)).data as Way) : null;
  }

  private returnAddress(state: string | undefined): string {
    const inside =
      state !== undefined && state.startsWith(this.basePath) && /^([/?#]|$)/.test(state.slice(this.basePath.length));
    return inside && !state.startsWith(`${this.basePath}/callback`) ? state : this.basePath;
  }
}
