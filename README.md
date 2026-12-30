# Stellaegis.Administration

The administration screens of an application built on the Stellaegis base — its accounts, compartments, roles and
permissions —, a React application compiled into a package the host mounts.

> Nothing is released yet: the package serves its page, which has no screen so far.

The screens call the administration routes of Stellaegis.Identity, Stellaegis.Issuer and Stellaegis.Registry with a
token of the host's own issuer, and Stellaegis.Access decides every call.

## Mounting it

```csharp
builder.Services.AddStellaegisAdministration(builder.Configuration);   // Stellaegis:Administration
...
app.MapStaticAssets();               // the compiled application
app.MapStellaegisAdministration();   // under /admin, or the prefix given
```

An application that installs the package needs no Node: the application is compiled in it.

Every address under the prefix answers one page, which reads the screen from the address; a name with an extension is a
file, and answers 404. The page holds no data and is open to anyone, whatever the host requires elsewhere: each route it
calls decides for itself. It refuses to be framed. The path base of the host and the groups the screens are mapped in are
read from the request, and nothing is compiled for one host.

| Option | Default | |
| --- | --- | --- |
| `ApiBase` | `/api/admin` | Where the administration routes are: a path of this host, or the address of another; no trailing slash |

## Building it

.NET 10 and Node 22.12 or later. `dotnet build` installs the packages of `ui/` from its lock file and compiles the
application into `src/Stellaegis.Administration/wwwroot`, which git ignores; each step runs when its inputs changed.
`npm run lint`, in `ui/`, checks the TypeScript.

TypeScript stays on 6.0 until `typescript-eslint` accepts 7.

## The example host

`samples/` holds a host that composes the whole base with the screens, on PostgreSQL or on SQL Server:
[samples/README.md](samples/README.md).

## License

[MIT](LICENSE). The package contains third-party code: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
