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

    /// <inheritdoc/>
    public string? FindError()
    {
        if (string.IsNullOrWhiteSpace(ApiBase) || ApiBase.EndsWith('/'))
            return "ApiBase is a path or an address without a trailing slash, such as /api/admin.";
        // A path is told by its slash first: on Linux, Uri takes /api/admin for a file. Two slashes name another host.
        if (ApiBase.StartsWith('/'))
            return ApiBase.StartsWith("//", StringComparison.Ordinal) ? "ApiBase names a host without its scheme: write https://…" : null;
        return Uri.TryCreate(ApiBase, UriKind.Absolute, out var address) && (address.Scheme == Uri.UriSchemeHttps || address.Scheme == Uri.UriSchemeHttp)
            ? null
            : "ApiBase is neither a path starting with a slash nor an http or https address.";
    }
}
