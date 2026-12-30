using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Stellaegis.Access;
using Stellaegis.Access.AspNetCore;
using Stellaegis.Primitives;
using Stellaegis.Primitives.AspNetCore;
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
    /// for a menu to offer nothing they do not hold, and whether the application has several compartments, for the screens
    /// to say nothing of them when it has one. It asks an authenticated caller and no operation: a person who holds nothing
    /// gets two empty lists. A courtesy — every route decides again.
    /// </summary>
    /// <remarks>
    /// The operations are those held in the base, <c>stellaegis</c>, whose routes the screens call: the route belongs to it,
    /// whatever the group it is mapped in says.
    /// </remarks>
    /// <exception cref="InvalidOperationException">This host can read no right: it holds Access neither in process nor over HTTP.</exception>
    public static IEndpointConventionBuilder MapAdministrationEndpoints(this IEndpointRouteBuilder endpoints)
    {
        Guard.NotNull(endpoints);
        if (endpoints.ServiceProvider.GetRequiredService<IServiceProviderIsService>().IsService(typeof(IAccessRights)) is false)
            throw new InvalidOperationException("GET me reads the rights of the caller, and this host has no Access: register Stellaegis.Access.PostgreSQL or .SqlServer to hold it, or Stellaegis.Access.Client to ask it.");

        return endpoints.MapGet("/me", async (HttpContext http, ApplicationFrame frame, CancellationToken cancellationToken) =>
        {
            http.Response.Headers.CacheControl = "no-store";
            var rights = await http.ReadAccessRightsAsync(cancellationToken);
            return new AdministrationRights(rights.Allowed, rights.AwaitingSecondFactor, frame.Compartments == CompartmentCount.Many);
        }).OfApplication(BaseCode).RequireAuthorization();
    }

    // The code of the base, BaseApplication.Code of Stellaegis.Registry, which this package has no other reason to reference.
    private const string BaseCode = "stellaegis";

    private static readonly string[] Read = [HttpMethods.Get, HttpMethods.Head];
}

/// <summary>What <c>GET me</c> answers: what the caller may do on the platform, and what the screens have to know of the application.</summary>
/// <param name="Allowed">The operations of the base a route would allow to this session, as <c>target.name</c>.</param>
/// <param name="AwaitingSecondFactor">Those held, and refused to this session until it proves a second factor.</param>
/// <param name="ManyCompartments">Whether the application has several compartments.</param>
internal sealed record AdministrationRights(IReadOnlyList<string> Allowed, IReadOnlyList<string> AwaitingSecondFactor, bool ManyCompartments);
