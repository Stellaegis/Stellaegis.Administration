# The example host

`Stellaegis.Administration.Sample` composes the whole base — accounts, issuer, access, registry, mails — with the administration
screens over it, in one process on port 7141, or in five behind a proxy. It has one compartment, the company `acme`, or several, and the
shared space the platform is administered from. The rest of the base comes from NuGet.

## The engine

`Sample:Engine` chooses the engine that holds the five schemas, `PostgreSQL` unless changed, or `SqlServer`. Each has two
connection strings under `Sample:{Engine}`: the application's, and the installer's, which creates the database. As they
are written, PostgreSQL is reached at `127.0.0.1` as `postgres` without a password, and SQL Server at `localhost` under
integrated security. Another instance is named outside the repository:

```powershell
cd samples/Stellaegis.Administration.Sample
dotnet user-secrets set "Sample:Engine" "SqlServer"
dotnet user-secrets set "Sample:SqlServer:ConnectionString" "Server=MACHINE\INSTANCE;Database=stellaegis_administration_sample;Integrated Security=true;TrustServerCertificate=true"
dotnet user-secrets set "Sample:SqlServer:InstallerConnectionString" "Server=MACHINE\INSTANCE;Database=master;Integrated Security=true;TrustServerCertificate=true"
```

On PostgreSQL the application runs under a role of its own. On SQL Server the example runs under the Windows account that
installed it, which owns the database: the rights of the application role are not exercised there.

## Installing and running

```powershell
dotnet run -- install --admin-email admin@acme.test
dotnet run
```

The installation prints the activation link of the first administrator, to open once the application runs. Run again, it
changes nothing. The screens are at `https://localhost:7141/admin`. The mails are written to the log until a relay is set, in
"E-mail sending"; its password is then encrypted in the vault, under the key at `Stellaegis:Secrets:Keys`.

The shared space requires a second factor: at the first sign-in, the screens send to the account page that enables it,
with an authenticator application.

A role given on the platform waits for a second administrator. While there is only one, they validate their own request in
"Pending requests", after signing in again with the second factor. Any request can also be validated on the server, under
the installer's connection, which stands for the second person:

```powershell
dotnet run -- validate                          # what waits
dotnet run -- validate <act-id>                 # or with --reject
```

The act records the account of the system that ran the verb. The application, already running, sees the right once the rights
it keeps are read again. An operator invited is sent their mail by the verb itself.
An invitation may also be handed over: its author gets the link in "Invitations", once it is validated.

## One compartment or several

An application has one compartment, a company that uses it alone, or several, its clients. `Sample:ManyCompartments` chooses, and
is set before the installation, in a database of its own:

```powershell
$env:Sample__ManyCompartments = "true"
$env:Sample__PostgreSQL__ConnectionString = "Host=127.0.0.1;Database=stellaegis_administration_clients;Username=administration_sample_app;Password=administration_sample_app"
dotnet run -- install --admin-email admin@acme.test
dotnet run
```

The menu then has "Compartments", where they are created, renamed, suspended, closed, given an owner, and where their
members are added, invited and removed. With one compartment, no screen speaks of it.

## The applications

The base is an application like the others, `stellaegis`, with the five platform roles of Stellaegis.Registry, named in
French. Two more share it, each declared by the manifest it would deliver, in
[applications/](Stellaegis.Administration.Sample/applications): invoicing and payroll. Neither runs here: what the example
shows is their operations in the catalogue, and their roles beside those of the base. Both have a clerk, whom the screens
tell apart by their application. No role of the base holds an operation of theirs.

`install` records every file of the folder, and says what each changed. A manifest that no longer declares an operation takes
it back from the roles that held it; a version older than the one in place is refused.

The installation also declares the client of the screens. Its addresses are in `appsettings.json`, under
`Stellaegis:Issuer:Clients:administration`: on another port, change them there, with `Urls`, `Stellaegis:Issuer:Issuer`,
`Stellaegis:Issuer:Bearer:Authority` and `Stellaegis:Identity:Links:PublicBaseUrl`.

## Under names, in one process or in five

`Sample:Domain` puts each part at its name — `identity.`, `admin.`, `admin.api.`, `access.api.` and `backplane.api.` of the
domain —, and the [Caddyfile](Stellaegis.Administration.Sample/Caddyfile) serves the names. It takes
[Caddy](https://caddyserver.com), its local authority trusted (`caddy trust`, once), and the five names resolved to this machine, in its hosts file.

`Sample:Parts` says what a process serves, `Authority`, `Screens`, `Routes`, `Access` or `Backplane`; everything when it is empty. The
installation is the same for both forms, and is run with the domain, which the client of the screens is declared with.

```powershell
$env:Sample__Domain = "example.test"; $env:SAMPLE_DOMAIN = "example.test"
dotnet run -- install --admin-email admin@acme.test

# One process behind every name
$env:Urls = "http://localhost:7150"; dotnet run
caddy run                                                     # in another terminal, from the folder of the host

# Or five, each in its terminal with Sample__Domain, and the proxy told where they are
$env:Sample__Parts = "Authority"; $env:Urls = "http://localhost:7150"; dotnet run
$env:Sample__Parts = "Screens";   $env:Urls = "http://localhost:7151"; dotnet run
$env:Sample__Parts = "Routes";    $env:Urls = "http://localhost:7152"; dotnet run
$env:Sample__Parts = "Access";    $env:Urls = "http://localhost:7153"; dotnet run
$env:Sample__Parts = "Backplane"; $env:Urls = "http://localhost:7154"; dotnet run
$env:SCREENS = "localhost:7151"; $env:ROUTES = "localhost:7152"; $env:ACCESS = "localhost:7153"; $env:BACKPLANE = "localhost:7154"
caddy run
```

The screens are at `https://admin.example.test/admin` in both. The authority and the routes share the schemas of the
accounts, of the issuer, of the registry and of the vault, and both send mails; Access alone holds its own, and the two
others reach it with a client the installation declares.

The bus, `Stellaegis.Backplane`, tells every process what another wrote: an account blocked, a token revoked, a right
withdrawn are refused everywhere at once, a relay changed is taken for the next mail, where each process would otherwise
keep what it knows until it next reads or its cache runs out. The authority, the routes and Access join it as they
start, and stop after a minute without it; the authority listens first, since the token they join with comes from it.
Only what a process holds in memory hangs on the bus: what an event has the example write is written where the event is
born.
