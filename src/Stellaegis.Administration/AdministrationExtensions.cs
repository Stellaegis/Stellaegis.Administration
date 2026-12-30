using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Stellaegis.Access;
using Stellaegis.Access.AspNetCore;
using Stellaegis.Primitives;
using Stellaegis.Primitives.Hosting;

namespace Stellaegis.Administration;

/// <summary>Registers the administration screens.</summary>
public static class AdministrationServiceCollectionExtensions
{
    /// <summary>
    /// Registers the administration screens, their options bound from <paramref name="sectionName"/> and validated when
    /// the host starts:
    /// <code>
    /// builder.Services.AddStellaegisAdministration(builder.Configuration);
    /// ...
    /// app.MapStaticAssets();   // the compiled application
    /// app.MapStellaegisAdministration();
    /// app.MapGroup("/api/admin").MapAdministrationEndpoints();   // beside the administration routes of the modules
    /// </code>
    /// </summary>
    public static IServiceCollection AddStellaegisAdministration(this IServiceCollection services, IConfiguration configuration, string sectionName = AdministrationOptions.SectionName)
    {
        Guard.NotNull(configuration);
        Guard.NotWhiteSpace(sectionName);
        services.AddStellaegisOptions<AdministrationOptions>(configuration, sectionName);
        return services.AddPage();
    }

    /// <summary>
    /// Registers the administration screens with their options configured in code; otherwise as
    /// <see cref="AddStellaegisAdministration(IServiceCollection, IConfiguration, string)"/>.
    /// </summary>
    public static IServiceCollection AddStellaegisAdministration(this IServiceCollection services, Action<AdministrationOptions> configure)
    {
        Guard.NotNull(configure);
        services.AddStellaegisOptions(configure);
        return services.AddPage();
    }

    private static IServiceCollection AddPage(this IServiceCollection services)
    {
        services.TryAddSingleton<AdministrationPage>();
        return services;
    }
}

/// <summary>Maps the administration screens.</summary>
public static class AdministrationEndpointRouteBuilderExtensions
{
    /// <summary>
    /// Maps the screens under <paramref name="prefix"/>, <c>/admin</c> unless given: every address below it answers the
    /// one page of the application, which reads the screen from the address. A name with an extension is a file, and
    /// answers 404. The page holds no data and is open to anyone: each route it calls decides for itself.
    /// </summary>
    /// <remarks>The host serves the compiled application with <c>MapStaticAssets()</c> or <c>UseStaticFiles()</c>.</remarks>
    public static IEndpointConventionBuilder MapStellaegisAdministration(this IEndpointRouteBuilder endpoints, string prefix = "/admin")
    {
        Guard.NotNull(endpoints);
        Guard.NotWhiteSpace(prefix);
        // Resolved now: a package without its application is said at startup.
        var page = endpoints.ServiceProvider.GetService<AdministrationPage>()
            ?? throw new InvalidOperationException("The administration screens are not registered: call services.AddStellaegisAdministration(configuration).");
        var pages = endpoints.MapGroup(prefix.TrimEnd('/')).AllowAnonymous().ExcludeFromDescription();
        pages.MapMethods("/{**screen:nonfile}", Read, page.WriteAsync);
        pages.MapMethods("/silent-callback", Read, page.WriteSilentCallbackAsync);
        return pages;
    }

    /// <summary>
    /// Maps the one route the screens add to those of the modules, <c>GET me</c>: what the caller may do on the platform,
    /// for a menu to offer nothing they do not hold. It asks an authenticated caller and no operation: a person who holds
    /// nothing gets two empty lists. A courtesy — every route decides again.
    /// </summary>
    /// <exception cref="InvalidOperationException">A module of the base is not registered in this host; the message names it.</exception>
    public static IEndpointConventionBuilder MapAdministrationEndpoints(this IEndpointRouteBuilder endpoints)
    {
        Guard.NotNull(endpoints);
        var registered = endpoints.ServiceProvider.GetStellaegisModules().Select(module => module.Name).ToHashSet(StringComparer.Ordinal);
        var missing = Base.Where(module => !registered.Contains(module.Name)).Select(module => module.Package).ToList();
        if (missing.Count > 0)
            throw new InvalidOperationException($"The administration screens need the whole base, and this host does not register {string.Join(", ", missing)}.");

        return endpoints.MapGet("/me", (HttpContext http, CancellationToken cancellationToken) =>
        {
            http.Response.Headers.CacheControl = "no-store";
            return http.ReadAccessRightsAsync(cancellationToken);
        }).RequireAuthorization();
    }

    private static readonly string[] Read = [HttpMethods.Get, HttpMethods.Head];

    // By name: the screens call the routes of these modules and reference Access alone.
    private static readonly (string Name, string Package)[] Base =
    [
        ("identity", "Stellaegis.Identity"),
        ("issuer", "Stellaegis.Issuer"),
        (AccessModule.Name, "Stellaegis.Access"),
        ("registry", "Stellaegis.Registry"),
    ];
}
