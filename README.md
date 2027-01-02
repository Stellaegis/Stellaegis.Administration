# Stellaegis.Administration

The administration screens of an application built on the Stellaegis base — its accounts, compartments, roles and
permissions —, a React application compiled into a package the host mounts.

> Five screens are written: the people and what is done to them, the compartments and their members, the invitations to
> administer, the requests that wait to be validated, and the relay the mails leave by. The other screens follow.

The screens call the administration routes of Stellaegis.Identity, Stellaegis.Issuer, Stellaegis.Registry and
Stellaegis.Messaging with a token of the host's own issuer, and Stellaegis.Access decides every call.

A second package, `Stellaegis.Administration.Mails`, writes and sends the mails of the accounts and of the invitations.

## Mounting it

```csharp
builder.Services.AddStellaegisAdministration(builder.Configuration);   // Stellaegis:Administration
...
app.MapStaticAssets();               // the compiled application
app.MapStellaegisAdministration();   // under /admin, or the prefix given

var administration = app.MapGroup("/api/admin").OfApplication(BaseApplication.Code).RequireAuthorizationPerPermission();
...                                              // the administration routes of the modules
administration.MapRegistryInvitationEndpoints(); // among them the invitations, which have a screen
administration.MapAdministrationEndpoints();     // GET /api/admin/me
```

Several applications may share one base, and a right is an operation in one of them. These screens administer the base: every
route they call belongs to it, `stellaegis`, and asks for its operation there.

`GET me` tells the screens what the caller may do on the platform, for a menu to offer nothing they do not hold, and
whether the application has several compartments, for the screens to say nothing of them when it has one. It reads the
rights from Access, in the process of the host or through Stellaegis.Access.Client.

An application that installs the package needs no Node: the application is compiled in it.

Every address under the prefix answers one page, which reads the screen from the address; a name with an extension is a
file, and answers 404. The page holds no data and is open to anyone, whatever the host requires elsewhere: each route it
calls decides for itself. It refuses to be framed. The path base of the host and the groups the screens are mapped in are
read from the request, and nothing is compiled for one host.

| Option | Default | |
| --- | --- | --- |
| `ApiBase` | `/api/admin` | Where the administration routes are: a path of this host, or the address of another; no trailing slash |
| `Authority` | this host | The address of the issuer, when it is another host; no trailing slash |
| `ClientId` | `administration` | The client the screens sign in as |
| `Scope` | `administration` | The scope whose audience the administration routes accept |
| `ApplicationName` | none | The name of the application, beside the logo and in the title of the page |
| `LogoPath` | none | The logo, in the header: a path of this host or an address |
| `FaviconPath` | none | The icon of the browser tab: a path of this host or an address |
| `HandDelivery` | `false` | Whether the link of an invitation may be handed over beside being sent: as `Stellaegis:Registry:Invitations:HandDelivery` says on the host of the routes |
| `AccentColor` | `#2f5f8f` | The color of the buttons, the links and the selection, as `#rrggbb` |
| `StylesheetPath` | none | A stylesheet of the host: a path of this host or an address |

## What it looks like

The light and the dark themes are both drawn from `AccentColor`. The color is used as it is where white text can be read on
it, and darkened otherwise: a bright yellow gives dark yellow buttons. Each person chooses light, dark or the setting of
their device, which their browser keeps.

The stylesheet comes after the styles of the screens, and redefines the variables of Fluent UI, in one theme or in both:

```css
.stellaegis-administration { --borderRadiusMedium: 8px; }
[data-theme="dark"] .stellaegis-administration { --colorNeutralBackground2: #1b1f24; }
```

The texts are in French and in English: in the language of the person's account when it is one of them, else in the one the
host chose for the request, else in English.

The menu names the screens the person may open, and no other; the address of another says that access is denied. Under
768 px, the menu folds behind a button.

## The screens

| Screen | Opens with | Shows |
| --- | --- | --- |
| `people` | `users.read` | The accounts, 50 at a time, found by the beginning of any word of their name or e-mail, whatever the accents. The record of a person: their account, and the roles they hold on the platform (`operators.read`) and in the application (`memberships.read`), by the titles `roles.read` gives, and the applications they have open (`tokens.read`) |
| `compartments` | `compartments.read` | Only when the application has several. The compartments, 50 at a time, found by the beginning of any word of their name or code. One that is opened shows its owner and its members (`memberships.read`), listed and searched the same way, and the roles of each there |
| `invitations` | `operators.read` | Who is invited to administer, from the request to the acceptance. With `operators.grant` and `roles.read`, somebody is invited: an address and the roles they will hold. With `operators.revoke`, an invitation not accepted yet is withdrawn |
| `requests` | `operators.read` | What waits to be validated: a role of the platform given, above all. With `validations.decide`, a request is validated or refused by somebody else than its author, who may withdraw it. When nobody else could, its author validates it, after signing in again with the second factor (Stellaegis.Registry 8.3.0). A role to create or change is shown whole — what it allows in each application, what the change adds and takes away, the roles it gives —, an operator to invite with their address and roles. A request the screen cannot read is not validated there |
| `mail` | `messaging.read` | The relay the platform sends its mails by: its server, its account, the sender. With `messaging.write`, it is set, removed, and tried by a message whose answer from the server is shown as it is. A relay deployed with the host is shown and tried, not changed |

### What is done to a person

| Gesture | Needs | Offered when |
| --- | --- | --- |
| Add a person, or send their activation link again | `users.create` | The account is not activated |
| Send a password link | `users.recover` | The account is active and its address verified: a link to an address never proven could reach somebody else |
| Lift a lock, reset the second factor, sign out everywhere | `users.recover` | It applies to the account |
| Block, unblock | `users.block` | |
| Give or take a role in the application | `memberships.grant`, `memberships.revoke`; `memberships.add` for the first | The roles of the caller let them give it. It takes effect at once |
| Give or take a role on the platform | `operators.grant`, `operators.revoke` | The same. Given, it waits in `requests` to be validated; taken, it takes effect at once |

- **Nobody acts on their own account**: its record is read, and says where the person manages it. The role of the owner is
  neither given nor taken here.
- **The routes decide.** The screen offers what the rights of the caller allow; a refusal is said in the dialog, which stays.
- **Signing out everywhere** revokes the tokens at once and closes every session together. One closed alone would open again
  by itself, on the session the person still has with the issuer. The pages of the issuer themselves follow within
  `Stellaegis:Identity:Session:ValidationInterval`, five minutes unless set.
- **An administrator alone** has nobody to validate their first request. The host gives them a second channel on the server,
  through `IValidations` of Stellaegis.Registry: the example host has a verb for it, `validate`.
- **An application is listed once**, by the last access the issuer gave it: these screens, which keep no refresh token, get
  a new one at each renewal.

- **Roles are offered by application** when several have some. A role goes by its title; two that share one, the clerk of
  invoicing and that of payroll, are told apart by the name of their application, which `catalog.read` gives, and its code otherwise.

The screens need the routes of Stellaegis.Identity 9.4.0, Stellaegis.Issuer 5.8.0 and Stellaegis.Registry 8.3.0, and
Stellaegis.Access 7.1.0.

### What is done to a compartment

| Gesture | Needs | |
| --- | --- | --- |
| Create | `compartments.create` | Its code, proposed from its name, never changes. Its owner may be chosen at once (`ownership.designate`) |
| Rename | `compartments.rename` | |
| Suspend, resume | `compartments.suspend` | Nobody has access meanwhile; the members and their roles are kept |
| Close for good | `compartments.terminate` | Its name is typed to confirm. Its code is not used again |
| Choose the owner | `ownership.designate` | When there is none. It takes effect at once |
| Replace the owner | `ownership.rescue` | For an owner who can no longer be reached. It waits in `requests` to be validated |
| Add a member, with their first roles | `memberships.add`, `memberships.grant` | Somebody who has an account |
| Invite somebody | `invitations.send` | Somebody who has none; the compartment has to be active. `invitations.cancel` withdraws it |
| Give or take a role, remove a member | `memberships.grant`, `memberships.revoke`, `memberships.remove` | Neither to the owner nor to oneself |

- **A person is chosen in the registry** (`directory.read`), on the copy it keeps of their name and address. The host carries
  there what changes in Identity, on `UserProfileChangedEvent` and `UserSecurityStampRenewedEvent`: the example host does.
- **The code of a role** shows when the caller may not read the titles of the roles (`roles.read`).

### Inviting an administrator

- **The roles offered** are those of the platform that the roles of the caller let them give, by application when several have some.
- **The request is validated first**, in `requests`, by another administrator when one can. Until then nothing leaves, and no link exists.
- **Sent**, the default: the mail leaves once the request is validated.
- **Handed over**, where the host allows it: once the request is validated, its author alone gets the link from the screen, once.
  The registry keeps no copy of it; lost, it is replaced by a new invitation. The person verifies their address from their
  account before they accept, since no mail has proven it.
- **The link** opens `/invitation` of Stellaegis.Identity.Server, on the host of the issuer.

### The relay

A password or a certificate is written and never read: the screen only knows that one is stored. It is asked for again when
the server, the port or the encryption changes, so that it is not sent to a server it was not given for. The screen needs
`MapMessagingAdminEndpoints` of Stellaegis.Messaging.AspNetCore, on the host of the routes.

Whoever changes the relay reads the mail it carries, password links included. Changing or removing it therefore takes a
sign-in less than five minutes old, with the second factor where the platform requires one. The screen asks for it in
another window and keeps what was typed, then saves. The administrators are told through the former relay, by the mails below.

The address holds what is shown — the search, the page, the record that is open —: a link sent to somebody with the same
rights opens the same screen. The search, the order and the pages are those of the routes: nothing is filtered in the
browser, which never holds more than one page.

## The mails

`Stellaegis.Administration.Mails` answers the ports the modules leave to the host, `IIdentityMailer`,
`IInvitationSender` and `IRelayChangeNotice`: a code to check an address or to sign in, the links that activate an account, choose a new password,
approve or undo a change of address, the notices of an address already registered and of an account locked, the invitation
to the application and that of an operator, to administer it, the notice of a relay changed or removed. Each is in French and in English, as text and as HTML.

```csharp
builder.Services.AddStellaegisEmail(builder.Configuration);
builder.Services.AddStellaegisMailKitTransport();                           // Stellaegis.Messaging.MailKit
builder.Services.AddStellaegisEmailVaultConfiguration(builder.Configuration);   // the relay kept in the vault, …
builder.Services.AddStellaegisMessagingConfigStore(builder.Configuration);      // … and set from the screen
builder.Services.AddStellaegisAdministrationMails(builder.Configuration);   // Stellaegis:Administration:Mails
```

| Option | Default | |
| --- | --- | --- |
| `ApplicationName` | required | The name the mails speak of, in their subject and their text |
| `AccentColor` | `#2f5f8f` | The color of the button, as `#rrggbb` |
| `DefaultCulture` | `en` | The language, when neither the account nor the request says one of the two |

- **The relay is that of the platform**: the frame of the host declares a shared space, and the mails are sent under it.
- **Without a relay, no mail is sent**: the log has the recipient and the subject of each, and its text, links and codes
  included, in the `Development` environment alone.
- **A change of relay** is told to every active operator whose role holds `messaging.write`, its author included, since it may
  not be them. The process that serves the routes of the relay has to register the registry.
- **Other words**: a port the host registers itself before the call is kept, one by one or all.
- **An invitation leaves when it is validated**, by the process where it is: a command that validates acts and ends there
  sends its mail before it ends, as `SentAtOnce` of the example host does, since no worker of the outbox runs in it.
- **Several processes**: the one that serves the issuer sends mails too. It hears of a relay changed through the bus, by
  `MessagingConfigChangedEvent`, or takes it once its cache runs out. The example host wires it.

## Signing in

The screens are a public client of the issuer, with an authorization code and PKCE. The installation declares it:

- a client `administration`, public, with the scopes `email`, `profile` and `administration`;
- a scope `administration`, whose audience is among those the bearer of the host accepts;
- its addresses, for a host at `https://app.example.com` with the default prefix: `https://app.example.com/admin/callback`
  and `https://app.example.com/admin/silent-callback` to come back to, `https://app.example.com/admin` after a logout;
- access tokens the bearer can read: `Stellaegis:Issuer:EncryptAccessTokens` to `false`, or the encryption certificate
  given to the bearer.

The access token stays in the memory of the page, and no refresh token is asked for. A reload goes through the
issuer and comes back to the same address, without a login page while the session on the issuer lasts. A call made with
less than 30 seconds of the token left first gets a new one, in a hidden frame. Nothing is renewed on a timer: an
unattended page does not keep the session open. Once the session has ended, a dialog says so over the current screen, and
signing in again reopens its address. A session closed by an administrator, or by a new password, may keep for a few
minutes a cookie whose code the issuer refuses: the login page is then asked for.

Where the platform requires a second factor, a session without one is told to enable it and sign in again. A person who
holds no right is told so.

## One host or several

The screens, the issuer and the administration routes may each run on a host of its own. Give each a name under one
domain, and keep the paths: the same addresses then serve one process or several, and only where the names lead changes.

| Name | Serves |
| --- | --- |
| `identity.example.com` | the issuer and the pages of the accounts |
| `admin.example.com/admin` | the screens |
| `admin.api.example.com/api/admin/…` | the administration routes, which a proxy may send to several services by their path |

```text
Stellaegis:Administration:Authority = https://identity.example.com
Stellaegis:Administration:ApiBase   = https://admin.api.example.com/api/admin
```

- **CORS.** The issuer and the routes are then on another origin than the screens: both accept `https://admin.example.com`,
  with the headers `Authorization` and `Content-Type`, and without credentials. A browser refuses the sign-in otherwise.
- **One domain.** The hidden frame that renews the token needs the cookie of the issuer, which a browser sends within one
  site: `identity.example.com` and `admin.example.com` are one, `identity.example.com` and `admin.example.org` are not.
  With an issuer on another site, the session is said to have ended each time a token runs out.
- **Access apart.** The host of the routes asks it with a client of its own, granted `stellaegis:decisions.read` in the shared space.
- **A bus between them.** `Stellaegis.Backplane` tells every process of an account blocked or a right withdrawn in another.

The example host plays both forms.

## Building it

.NET 10 and Node 22.22 or later. `dotnet build` installs the packages of `ui/` from its lock file and compiles the
application into `src/Stellaegis.Administration/wwwroot`, which git ignores; each step runs when its inputs changed.
In `ui/`, `npm run lint` checks the TypeScript and `npm test` what the screens decide: the colors, the state of an account
and what applies to it, the relay to save.

TypeScript stays on 6.0 until `typescript-eslint` accepts 7.

## The example host

`samples/` holds a host that composes the whole base with the screens, in one process or in five, on PostgreSQL or on SQL
Server: [samples/README.md](https://github.com/Stellaegis/Stellaegis.Administration/blob/main/samples/README.md).

## Security

Report a vulnerability in private, as [the security policy](https://github.com/Stellaegis/Stellaegis.Administration/security/policy) says,
and not in a public issue.

## License

[MIT](LICENSE). The package contains third-party code: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
