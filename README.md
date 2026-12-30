# Stellaegis.Administration

The administration screens of an application built on the Stellaegis base — its accounts, compartments, roles and
permissions —, a React application compiled into a package the host mounts.

> Nothing is released yet. The first screen is written: the people, listed, searched and read. What is done to them, and
> the other screens, follow.

The screens call the administration routes of Stellaegis.Identity, Stellaegis.Issuer and Stellaegis.Registry with a
token of the host's own issuer, and Stellaegis.Access decides every call.

## Mounting it

```csharp
builder.Services.AddStellaegisAdministration(builder.Configuration);   // Stellaegis:Administration
...
app.MapStaticAssets();               // the compiled application
app.MapStellaegisAdministration();   // under /admin, or the prefix given

var administration = app.MapGroup("/api/admin");
...                                              // the administration routes of the modules
administration.MapAdministrationEndpoints();     // GET /api/admin/me
```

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
| `people` | `users.read` | The accounts, 50 at a time, found by the beginning of any word of their name or e-mail, whatever the accents. The record of a person: their account, and the roles they hold on the platform (`operators.read`) and in the application (`memberships.read`), by the titles `roles.read` gives |

The address holds what is shown — the search, the page, the record that is open —: a link sent to somebody with the same
rights opens the same screen. The search, the order and the pages are those of the routes: nothing is filtered in the
browser, which never holds more than one page.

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
signing in again reopens its address.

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
- **Access apart.** The host of the routes asks it with a client of its own, granted `decisions.read` in the shared space.
- **A bus between them.** `Stellaegis.Backplane` tells every process of an account blocked or a right withdrawn in another.

The example host plays both forms.

## Building it

.NET 10 and Node 22.22 or later. `dotnet build` installs the packages of `ui/` from its lock file and compiles the
application into `src/Stellaegis.Administration/wwwroot`, which git ignores; each step runs when its inputs changed.
In `ui/`, `npm run lint` checks the TypeScript and `npm test` that the text stays readable whatever the accent.

The previews of Stellaegis.Access 6.2.0 and Stellaegis.Identity 9.3.0 are on no feed yet. Until they are published, pack
them from their repositories, cloned beside this one, into a folder of your choice, and name it as a source of the
restore:

```powershell
$packages = "$HOME\stellaegis-previews"
dotnet pack ../access -c Release -p:Version=6.2.0-preview.3 -o $packages
dotnet pack ../identity -c Release -p:Version=9.3.0-preview.1 -o $packages
$env:RestoreAdditionalProjectSources = $packages
dotnet build
```

TypeScript stays on 6.0 until `typescript-eslint` accepts 7.

## The example host

`samples/` holds a host that composes the whole base with the screens, in one process or in five, on PostgreSQL or on SQL
Server: [samples/README.md](samples/README.md).

## License

[MIT](LICENSE). The package contains third-party code: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
