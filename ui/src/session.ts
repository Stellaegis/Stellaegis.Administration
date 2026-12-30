import { InMemoryWebStorage, UserManager, WebStorageStateStore, type User } from 'oidc-client-ts';
import type { Host } from './host';

/** The session at the issuer is over, or another person's: only a new sign-in goes further. */
export class SessionEnded extends Error {}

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

  private readonly basePath: string;
  private readonly manager: UserManager;
  private renewal: Promise<User> | null = null;

  constructor(host: Host) {
    const application = window.location.origin + host.basePath;
    const authority = new URL(host.authority || '/', window.location.origin).href.replace(/\/$/, '');
    this.accountUrl = `${authority}/account`;
    this.basePath = host.basePath;
    this.manager = new UserManager({
      authority,
      client_id: host.clientId,
      scope: `openid profile email ${host.scope}`,
      redirect_uri: `${application}/callback`,
      silent_redirect_uri: `${application}/silent-callback`,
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
   */
  async open(): Promise<User> {
    if (window.location.pathname !== `${this.basePath}/callback`) {
      return this.signIn();
    }
    const user = await this.manager.signinRedirectCallback();
    window.history.replaceState(null, '', this.returnAddress(user.state));
    return user;
  }

  /** Leaves for the issuer, to come back to this address; `again` asks for the login even though a session is open. */
  async signIn({ again = false } = {}): Promise<never> {
    const { pathname, search, hash } = window.location;
    await this.manager.signinRedirect({ state: pathname + search + hash, ...(again && { prompt: 'login' }) });
    return new Promise<never>(() => {});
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

  private returnAddress(state: unknown): string {
    const inside =
      typeof state === 'string' && state.startsWith(this.basePath) && /^([/?#]|$)/.test(state.slice(this.basePath.length));
    return inside && !state.startsWith(`${this.basePath}/callback`) ? state : this.basePath;
  }
}
