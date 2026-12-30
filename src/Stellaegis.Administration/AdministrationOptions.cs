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

    /// <inheritdoc/>
    public string? FindError()
    {
        if (string.IsNullOrWhiteSpace(ClientId))
            return "ClientId is required.";
        if (string.IsNullOrWhiteSpace(Scope))
            return "Scope is required.";
        if (Authority is not null && (Authority.EndsWith('/') || !IsHttpAddress(Authority)))
            return "Authority is an http or https address without a trailing slash, or nothing when this host is the issuer.";
        if (string.IsNullOrWhiteSpace(ApiBase) || ApiBase.EndsWith('/'))
            return "ApiBase is a path or an address without a trailing slash, such as /api/admin.";
        // A path is told by its slash first: on Linux, Uri takes /api/admin for a file. Two slashes name another host.
        if (ApiBase.StartsWith('/'))
            return ApiBase.StartsWith("//", StringComparison.Ordinal) ? "ApiBase names a host without its scheme: write https://…" : null;
        return IsHttpAddress(ApiBase) ? null : "ApiBase is neither a path starting with a slash nor an http or https address.";
    }

    private static bool IsHttpAddress(string value)
        => Uri.TryCreate(value, UriKind.Absolute, out var address) && (address.Scheme == Uri.UriSchemeHttps || address.Scheme == Uri.UriSchemeHttp);
}
