using System.Buffers;
using Stellaegis.Primitives.Hosting;

namespace Stellaegis.Administration;

/// <summary>What the host says of the administration screens, under <c>Stellaegis:Administration</c>.</summary>
public sealed class AdministrationOptions : IValidatableOptions
{
    /// <summary>The configuration section the options are bound from.</summary>
    public const string SectionName = "Stellaegis:Administration";

    /// <summary>
    /// Where the administration routes of the modules are, without a trailing slash: a path of this host, under its path
    /// base, or the absolute address of another host. <c>/api/admin</c> unless given.
    /// </summary>
    public string ApiBase { get; set; } = "/api/admin";

    /// <summary>
    /// The address of the issuer the screens sign in with, without a trailing slash; <see langword="null"/>, the default,
    /// when this host is the issuer.
    /// </summary>
    public string? Authority { get; set; }

    /// <summary>
    /// The public client the installation declared for the screens, with the addresses <c>{prefix}/callback</c> and
    /// <c>{prefix}/silent-callback</c> to come back to, and <c>{prefix}</c> after a logout. <c>administration</c> unless given.
    /// </summary>
    public string ClientId { get; set; } = "administration";

    /// <summary>The scope whose audience the administration routes accept. <c>administration</c> unless given.</summary>
    public string Scope { get; set; } = "administration";

    /// <summary>The name of the application administered, shown beside its logo and in the title of the page. None unless given.</summary>
    public string? ApplicationName { get; set; }

    /// <summary>The logo, in the header of every screen: a path of this host, under its path base, or an address. None unless given.</summary>
    public string? LogoPath { get; set; }

    /// <summary>The icon of the browser tab: a path of this host, under its path base, or an address. None unless given.</summary>
    public string? FaviconPath { get; set; }

    /// <summary>
    /// Whether the screens offer to hand over the link of an invitation, beside sending it: <c>true</c> where the host of the
    /// routes allows it, by <c>Stellaegis:Registry:Invitations:HandDelivery</c>. <c>false</c> unless given.
    /// </summary>
    public bool HandDelivery { get; set; }

    /// <summary>
    /// The color of the buttons, the links and the selection, as <c>#rrggbb</c>. The screens draw their light and dark
    /// themes from it, and darken it where white text could not be read on it. <c>#2f5f8f</c> unless given, the color of
    /// the account pages of Stellaegis.Identity.
    /// </summary>
    public string AccentColor { get; set; } = "#2f5f8f";

    /// <summary>
    /// A stylesheet of the host, loaded after the styles of the screens: a path of this host, under its path base, or an
    /// address. It redefines the variables of Fluent UI under <c>.stellaegis-administration</c>, and
    /// <c>[data-theme=dark]</c> tells the dark theme. None unless given.
    /// </summary>
    public string? StylesheetPath { get; set; }

    /// <inheritdoc/>
    public string? FindError()
    {
        if (string.IsNullOrWhiteSpace(ClientId))
            return "ClientId is required.";
        if (string.IsNullOrWhiteSpace(Scope))
            return "Scope is required.";
        if (Authority is not null && (Authority.EndsWith('/') || !IsHttpAddress(Authority)))
            return "Authority is an http or https address without a trailing slash, or nothing when this host is the issuer.";
        if (!IsColor(AccentColor))
            return "AccentColor is a color as #rrggbb, such as #2f5f8f.";
        foreach (var (name, file) in new[] { (nameof(LogoPath), LogoPath), (nameof(FaviconPath), FaviconPath), (nameof(StylesheetPath), StylesheetPath) })
        {
            if (!string.IsNullOrEmpty(file) && !IsLocalPath(file) && !IsHttpAddress(file))
                return $"{name} is a path starting with a slash, an http or https address, or nothing.";
        }
        if (string.IsNullOrWhiteSpace(ApiBase) || ApiBase.EndsWith('/'))
            return "ApiBase is a path or an address without a trailing slash, such as /api/admin.";
        // A path is told by its slash first: on Linux, Uri takes /api/admin for a file. Two slashes name another host.
        if (ApiBase.StartsWith('/'))
            return ApiBase.StartsWith("//", StringComparison.Ordinal) ? "ApiBase names a host without its scheme: write https://…" : null;
        return IsHttpAddress(ApiBase) ? null : "ApiBase is neither a path starting with a slash nor an http or https address.";
    }

    private static bool IsColor(string? value)
        => value is { Length: 7 } && value[0] == '#' && value.AsSpan(1).IndexOfAnyExcept(HexDigits) < 0;

    // One slash, then anything but another or a backslash: "//host" and "/\host" are other hosts to a browser.
    private static bool IsLocalPath(string value)
        => value.StartsWith('/') && !value.StartsWith("//", StringComparison.Ordinal) && !value.StartsWith("/\\", StringComparison.Ordinal);

    private static readonly SearchValues<char> HexDigits = SearchValues.Create("0123456789abcdefABCDEF");

    private static bool IsHttpAddress(string value)
        => Uri.TryCreate(value, UriKind.Absolute, out var address) && (address.Scheme == Uri.UriSchemeHttps || address.Scheme == Uri.UriSchemeHttp);
}
