# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **The package**: `AddStellaegisAdministration` and `MapStellaegisAdministration`, the React application compiled into it as
  static web assets, and the page that loads it wherever the host mounts it.
- **The sign-in**: a public client with a code and PKCE, the token in memory, renewed on demand while the session lasts. A
  session without the second factor the platform requires, a person without rights and a session that has ended are each
  told so.
- `MapAdministrationEndpoints`: `GET me`, what the caller may do on the platform, read from Access in the process of the
  host or over HTTP, and whether the application has several compartments.
- **The people**: the accounts searched and read a page at a time, and the record of one, with their roles. It needs
  Stellaegis.Identity 9.3.0.
- **The shell**: a menu of the screens the person may open, light and dark themes, French and English, from a phone to a
  desk. The host gives its name, its logo, its favicon, an accent color and a stylesheet: `ApplicationName`, `LogoPath`,
  `FaviconPath`, `AccentColor`, `StylesheetPath`.
- **The screens, the issuer and the routes on hosts of their own**, under one domain: `Authority` and `ApiBase`.
