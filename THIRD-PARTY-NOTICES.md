# Third-party notices

Stellaegis.Administration is licensed under the MIT License (see [LICENSE](LICENSE)).

**The package contains third-party code**: the React application under `ui/` is compiled with the libraries it uses.
Their licenses and copyright notices, written by the build from what it compiled in, travel in the package as
`staticwebassets/licenses.md`, which a host serves at `/_content/Stellaegis.Administration/licenses.md`. The libraries
the application names:

| Component | License (SPDX) | Project |
| --- | --- | --- |
| React | MIT | <https://github.com/facebook/react> |
| Fluent UI React v9 | MIT | <https://github.com/microsoft/fluentui> |
| Fluent UI System Icons | MIT | <https://github.com/microsoft/fluentui-system-icons> |
| React Router | MIT | <https://github.com/remix-run/react-router> |
| oidc-client-ts | Apache-2.0 | <https://github.com/authts/oidc-client-ts> |

The package references the packages below, which NuGet installs alongside it:

| Component | License (SPDX) | Project |
| --- | --- | --- |
| Stellaegis.Primitives, Stellaegis.Primitives.Hosting | MIT | <https://github.com/Stellaegis/Stellaegis.Primitives> |
| Stellaegis.Access, Stellaegis.Access.AspNetCore | MIT | <https://github.com/Stellaegis/Stellaegis.Access> |
| Microsoft.Extensions.\* | MIT | <https://github.com/dotnet> |

It uses the ASP.NET Core shared framework, which the host already has. The tools that build and test it — TypeScript,
Vite, ESLint, xUnit, the ASP.NET Core test host — and what the example host under `samples/` references are not part of the
package.
