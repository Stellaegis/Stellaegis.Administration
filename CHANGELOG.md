# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [6.2.0] — 2027-01-02

The relay is changed after a recent sign-in, and the administrators are told of it.

### Security

- **Changing or removing the relay asks for a recent sign-in**, which the routes of Stellaegis.Messaging 6.0.0 require. The screen
  asks for it in another window, keeps what was typed, and saves once the person is back. Should somebody else sign in there,
  nothing is saved and the session of the screen ends.
- **`Stellaegis.Administration.Mails` tells the administrators of a change of relay**, through the former one: every active
  operator whose role holds `messaging.write`, its author included. The mail says who, when, and from which server to which.

### Changed

- **It needs Stellaegis.Messaging 6.0.0.** Without a relay, the text of a mail is no longer in the log outside the
  `Development` environment; the screen says that no message is sent.

### Updating from 6.1.1

- Take Stellaegis.Messaging 6.0.0 in every host that maps its routes, with this version: the former screens do not ask for the
  sign-in, and could not change the relay any more.
- Nothing to declare at the issuer: the window comes back to `{prefix}/silent-callback`, which the client has already.
- A host that answers `IRelayChangeNotice` itself registers it before `AddStellaegisAdministrationMails`.

## [6.1.1] — 2027-01-02

The mails are those of the accounts of Identity 10.

### Changed

- **`Stellaegis.Administration.Mails` on `Stellaegis.Identity` 10.0.0 and `Stellaegis.Registry` 8.3.1**, which every host takes: what
  a stolen password could go past is closed there.
- **The example host on `Stellaegis.Issuer` 5.8.1.** ⚠ Every host takes it: the client of the screens and the audience of the
  administration routes are both named `administration`, so that an identity token passed there for an access token.

### Updating from 6.1.0

Nothing changes in the code of a host, nor in the schema. The screens are unchanged.

## [6.1.0] — 2027-01-01

A fifth screen, the compartments and their members; and an administrator alone brings in the second one from the screens.

### Added

- **The compartments**, when the application has several: listed and searched a page at a time, created, renamed, suspended,
  resumed, closed for good, given an owner or another one.
- **Their members**: listed and searched the same way, added, invited, removed, their roles given and taken.
- **The example host** takes several compartments, `Sample:ManyCompartments`.
- **An administrator alone validates their own request**, when nobody else could: the screen sends them to sign in again, with the
  second factor, then shows the request once more to confirm. The first administrator brings in the second without the server.

### Changed

- The record of a person and the requests name a compartment by its title, no longer by its code.
- It needs Stellaegis.Registry 8.3.0 and Stellaegis.Access 7.1.0.
- **The example host** suspends a compartment without removing its rights, hands the rights of several persons to Access at
  once, in its process or over HTTP, and copies into the registry a name or an address changed in Identity.

### Updating from 6.0.0

1. Take Stellaegis.Registry 8.3.0 and Stellaegis.Access 7.1.0 with it, then run the installation again, the hosts stopped: both
   add to their schemas.
2. Copy into the registry the names and the addresses changed in Identity, as the bus of the example does: the search of the
   compartments and of their members reads them there.
3. To suspend a compartment without removing its rights, the sink of the host implements `ISuspendingRightsSink`, as the one of the
   example does.

## [6.0.0] — 2026-12-30

The first version, numbered with the rest of the family. Four screens are in it: the people, the invitations to administer, the
requests that wait for a second administrator, and the relay of the mails. The roles, the compartments and the other screens follow.

### Added

- **The package**: `AddStellaegisAdministration` and `MapStellaegisAdministration`, the React application compiled into it as
  static web assets, and the page that loads it wherever the host mounts it.
- **The sign-in**: a public client with a code and PKCE, the token in memory, renewed on demand while the session lasts. A
  session without the second factor the platform requires, a person without rights and a session that has ended are each
  told so.
- `MapAdministrationEndpoints`: `GET me`, what the caller may do on the platform, read from Access in the process of the
  host or over HTTP, and whether the application has several compartments.
- **The people**: the accounts searched and read a page at a time, and the record of one, with their roles.
- **What is done to a person**: added, sent an activation or a password link, unlocked, blocked, signed out everywhere, their
  second factor reset, their roles given and taken. The record also lists the applications they have open. It needs
  Stellaegis.Identity 9.4.0 and Stellaegis.Issuer 5.8.0.
- **The requests**: a role given on the platform, a role made or changed, an operator invited wait for a second administrator,
  who reads what the request would do, then validates or refuses it; its author may withdraw it.
- **The invitations**: somebody invited to administer, with an address and roles, by a mail or by a link handed over; what is
  under way listed, and withdrawn. `HandDelivery` of the options offers the second way.
- **Several applications on one base**: the rights read are those held in the base, and the roles are offered by application.
  It needs Stellaegis.Registry 8.0.0 and Stellaegis.Access 7.0.0.
- **The sending of mails**: the relay of the platform set, removed and tried from a screen, with the answer of the server.
  It needs Stellaegis.Messaging 5.1.0.
- **`Stellaegis.Administration.Mails`**, a package of its own: the eight mails of the accounts, the invitation to
  the application and that of an operator, in French and in English, sent through Stellaegis.Messaging by the relay of the platform.
- **The shell**: a menu of the screens the person may open, light and dark themes, French and English, from a phone to a
  desk. The host gives its name, its logo, its favicon, an accent color and a stylesheet: `ApplicationName`, `LogoPath`,
  `FaviconPath`, `AccentColor`, `StylesheetPath`.
- **The screens, the issuer and the routes on hosts of their own**, under one domain: `Authority` and `ApiBase`.
