/** What the host says to the application, written in the page (AdministrationPage.cs). */
export type Host = {
  /** Where the application is mounted, without a trailing slash: `/admin`, or `/app/admin` behind a path base. */
  basePath: string;
  /** Where the administration routes are: a path of this host, or the address of another. */
  apiBase: string;
  /** The issuer: a path of this host, empty at its root, or the address of another. */
  authority: string;
  clientId: string;
  scope: string;
  /** The name of the application administered, when the host gives one. */
  applicationName: string | null;
  logoUrl: string | null;
  /** Whether the host of the routes lets an invitation be handed over. */
  handDelivery: boolean;
  /** `#rrggbb`: the theme is drawn from it. */
  accentColor: string;
  /** What the content security policy of the page asks of a style. */
  nonce: string;
};

export function readHost(): Host {
  const element = document.getElementById('stellaegis-host');
  if (!element?.textContent) {
    throw new Error('The page carries no host settings: it is not the one Stellaegis.Administration serves.');
  }
  return JSON.parse(element.textContent) as Host;
}
