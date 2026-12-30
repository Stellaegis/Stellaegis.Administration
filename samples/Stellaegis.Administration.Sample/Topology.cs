namespace Stellaegis.Administration.Sample;

/// <summary>
/// What one process of the example serves, <c>Sample:Parts</c>: everything unless told otherwise. The same program runs
/// once with all of them, or once per part, and no address changes between the two.
/// </summary>
[Flags]
public enum Parts
{
    /// <summary>The issuer and the pages of the accounts, at <c>identity.{domain}</c>.</summary>
    Authority = 1,

    /// <summary>The administration screens, at <c>admin.{domain}/admin</c>: files and a page, no database.</summary>
    Screens = 2,

    /// <summary>The administration routes the screens call, at <c>admin.api.{domain}/api/admin</c>.</summary>
    Routes = 4,

    /// <summary>The decision point, at <c>access.api.{domain}/api/access</c>, called by the other processes alone.</summary>
    Access = 8,

    /// <summary>One process for all.</summary>
    All = Authority | Screens | Routes | Access,
}

/// <summary>
/// The addresses of the parts under one domain, <c>Sample:Domain</c>. A name with <c>.api.</c> is a service without a
/// page of its own; a name without it has one. The path is the same wherever a part runs, so that one process or several
/// is a matter of where the names lead, never of configuration.
/// </summary>
/// <remarks>Without a domain, the addresses are those written in <c>appsettings.json</c>, all on one origin.</remarks>
public static class Topology
{
    /// <summary>The parts of this process, with their addresses written in the options of the modules.</summary>
    public static Parts From(IConfigurationManager configuration)
    {
        var parts = configuration["Sample:Parts"] is { Length: > 0 } named ? Enum.Parse<Parts>(named) : Parts.All;
        var settings = new Dictionary<string, string?>();

        // Two processes share no memory, and this example has no bus to say that a right was withdrawn: the yes of Access
        // are not kept. A host with Stellaegis.Backplane keeps them, and invalidates them on the events of Access.
        if (!parts.HasFlag(Parts.Access))
            settings["Stellaegis:Access:Cache:Enabled"] = "false";
        if (parts == Parts.Access)
            settings["Stellaegis:Issuer:Bearer:Audiences:0"] = "access";

        if (configuration["Sample:Domain"] is { Length: > 0 } domain)
        {
            var (identity, screens) = ($"https://identity.{domain}", $"https://admin.{domain}");
            settings["Stellaegis:Issuer:Issuer"] = identity;
            settings["Stellaegis:Issuer:Bearer:Authority"] = identity;
            settings["Stellaegis:Issuer:M2M:Authority"] = identity;
            settings["Stellaegis:Issuer:Clients:administration:RedirectUris:0"] = $"{screens}/admin/callback";
            settings["Stellaegis:Issuer:Clients:administration:RedirectUris:1"] = $"{screens}/admin/silent-callback";
            settings["Stellaegis:Issuer:Clients:administration:PostLogoutRedirectUris:0"] = $"{screens}/admin";
            settings["Stellaegis:Identity:Links:PublicBaseUrl"] = identity;
            settings["Stellaegis:Administration:Authority"] = identity;
            settings["Stellaegis:Administration:ApiBase"] = $"https://admin.api.{domain}/api/admin";
            settings["Stellaegis:Access:Client:BaseUrl"] = $"https://access.api.{domain}/api/access";
            settings["Cors:AllowedOrigins:0"] = screens;
        }

        configuration.AddInMemoryCollection(settings);
        return parts;
    }
}
