# Stellaegis.Administration

The administration screens of an application built on the Stellaegis base — its accounts, compartments, roles and
permissions —, a React application compiled into a package the host mounts.

> Nothing is released yet: the package is in design.

The screens call the administration routes of Stellaegis.Identity, Stellaegis.Issuer and Stellaegis.Registry with a
token of the host's own issuer, and Stellaegis.Access decides every call.

## License

[MIT](LICENSE)
