// The page a silent renewal comes back to, in its frame: it hands the address, which carries the answer of the issuer,
// to the application that opened the frame. The settings are the application's; nothing of them is read here.
import { UserManager } from 'oidc-client-ts';

void new UserManager({ authority: '-', client_id: '-', redirect_uri: '-' }).signinSilentCallback();
