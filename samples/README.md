# The example host

`Stellaegis.Administration.Sample` composes the whole base in one process — accounts, issuer, access, registry — with the
administration screens over it, on port 7141. One compartment, the company `acme`, and the shared space the platform is
administered from. The rest of the base comes from NuGet.

## The engine

`Sample:Engine` chooses the engine that holds the four schemas, `PostgreSQL` unless changed, or `SqlServer`. Each has two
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
changes nothing. The screens are at `https://localhost:7141/admin`; the mails are written to the log.

The shared space requires a second factor: at the first sign-in, the screens send to the account page that enables it,
with an authenticator application.

The installation also declares the client of the screens. Its addresses are in `appsettings.json`, under
`Stellaegis:Issuer:Clients:administration`: on another port, change them there, with `Urls`, `Stellaegis:Issuer:Issuer`,
`Stellaegis:Issuer:Bearer:Authority` and `Stellaegis:Identity:Links:PublicBaseUrl`.
