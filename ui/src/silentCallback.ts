// The page a sign-in beside the application comes back to: a silent renewal in its frame, or a sign-in asked again in its
// window. It hands the address, which carries the answer of the issuer, to the application that opened it. The settings are
// the application's; nothing of them is read here.
import { UserManager } from 'oidc-client-ts';

const manager = new UserManager({ authority: '-', client_id: '-', redirect_uri: '-' });
void (window.parent === window ? manager.signinPopupCallback() : manager.signinSilentCallback());
