using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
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
        return endpoints
            .MapMethods($"{prefix.TrimEnd('/')}/{{**screen:nonfile}}", [HttpMethods.Get, HttpMethods.Head], page.WriteAsync)
            .AllowAnonymous()
            .ExcludeFromDescription();
    }
}
