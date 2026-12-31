using Microsoft.Extensions.Options;
using Stellaegis.Access;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Issuer;
using Stellaegis.Primitives;
using Stellaegis.Primitives.Data;
using Stellaegis.Primitives.Hosting;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Sample;

/// <summary>
/// The installation, a verb of the host: the database and its schemas under the installer's connection, then the data the
/// application starts from, through the services of the modules. Every write names the actor <c>job:install</c>. Run
/// again, it changes nothing, and gives an administrator still to be activated a new link.
/// </summary>
public static class Install
{
    private static readonly Actor Installer = Actor.Job("install");

    public static async Task<int> RunAsync(Engine engine, ApplicationFrame frame, IServiceProvider provider, string[] args)
    {
        if (args is not ["--admin-email", var email])
        {
            Console.Error.WriteLine("usage: install --admin-email <email>");
            return 2;
        }

        await engine.CreateDatabaseAsync();
        var report = await DatabaseLifecycle.InstallAsync(engine.Databases, frame,
            (_, cancellationToken) => engine.OpenAsInstallerAsync(cancellationToken), engine.ApplicationRole, Installer);
        Console.WriteLine($"Schemas: {report.Applied.Count} script(s) applied, {report.Skipped.Count} already there.");

        await using var scope = provider.CreateAsyncScope();
        var services = scope.ServiceProvider;

        // The base, then the applications that share it: their operations in the catalogue, their roles, what each gives the
        // owner of a compartment.
        var delivered = SampleApplications.Delivered(provider.GetRequiredService<IHostEnvironment>().ContentRootPath);
        foreach (var manifest in delivered.Prepend(SampleApplications.Base(provider.GetStellaegisModules())))
        {
            var change = Required(await services.GetRequiredService<IApplications>().InstallAsync(manifest, Installer), $"The application {manifest.Code} was not installed");
            Console.WriteLine(change.IsEmpty
                ? $"Application {manifest.Code} {manifest.Version}: in place already."
                : $"Application {manifest.Code} {manifest.Version}: {change.AddedOperations.Count} operation(s) and {change.AddedRoles.Count} role(s) added, "
                    + $"{change.RemovedOperations.Count} and {change.ReleasedRoles.Count} no longer declared; the rights of {change.People} person(s) recomputed.");
        }
        // Everyone's rights once more: an Access that starts empty, or that an update emptied, receives them here.
        await services.GetRequiredService<IRightsProjection>().ProjectAllAsync();

        // The first administrator, without a password: they choose it behind the link printed at the end.
        var accounts = services.GetRequiredService<AccountAdministrationService>();
        const string displayName = "Jane Admin";
        string? token;
        Guid person;
        if (await services.GetRequiredService<IAuthUserStore>().GetByEmailAsync(Emails.Normalize(email)) is { } existing)
        {
            person = existing.UserUniqueId;
            token = existing.IsActivated ? null : Required(await accounts.IssueActivationAsync(person, TokenDelivery.Hand, Installer), "No activation link was issued").Token;
        }
        else
        {
            var created = Required(await accounts.CreateAsync(email, displayName, TokenDelivery.Hand, Installer), "The administrator was not created");
            person = created.UserUniqueId;
            token = created.ActivationToken;
        }

        var subject = person.ToString("N");
        Required(await services.GetRequiredService<IUserDirectory>().RecordAsync(subject, email, displayName, Installer), "The administrator was not recorded");
        var compartments = services.GetRequiredService<ICompartments>();
        if ((await compartments.GetAsync(SampleFrame.Company)).IsFailure)
            Required(await compartments.CreateAsync(SampleFrame.Company, "Acme SA", subject, Installer), "The compartment was not created");
        Required(await services.GetRequiredService<IOperators>().AssignAsync(subject, PlatformRoles.SuperAdmin, Installer), "The platform role was not assigned");
        Console.WriteLine($"Administrator {email}: owner of {SampleFrame.Company}, {PlatformRoles.SuperAdmin} on the platform.");

        // The client of the screens, its addresses in the configuration (Stellaegis:Issuer:Clients:administration), and the
        // scope that gives its tokens the audience this host accepts.
        var issuer = services.GetRequiredService<IssuerCatalog>();
        var screens = provider.GetRequiredService<IOptions<AdministrationOptions>>().Value;
        if ((await issuer.GetScopeAsync(screens.Scope)).IsFailure)
            Required(await issuer.CreateScopeAsync(new ScopeDefinition(screens.Scope, Description: "Administering the platform.")), "The scope was not declared");
        var client = new ClientDefinition(screens.ClientId, "Administration", ClientKind.Public, Scopes: ["email", "profile", screens.Scope]);
        Required((await issuer.GetClientAsync(screens.ClientId)).IsFailure ? await issuer.CreateClientAsync(client) : await issuer.UpdateClientAsync(client), "The client was not declared");
        Console.WriteLine($"Client {screens.ClientId} declared.");

        // What the processes call one another with, when they run apart: a client of their own, which the bus lets publish
        // and hear, and Access ask a decision and write what the registry computes. Its secret is in the configuration, beside the addresses above.
        foreach (var (name, description) in new[] { ("access", "Asking Access, between services."), ("backplane", "Publishing and hearing events, between services.") })
        {
            if ((await issuer.GetScopeAsync(name)).IsFailure)
                Required(await issuer.CreateScopeAsync(new ScopeDefinition(name, Description: description)), $"The scope {name} was not declared");
        }
        var backbone = new ClientDefinition("administration_services", "Administration services", ClientKind.Confidential, Scopes: ["access", "backplane"]);
        Required((await issuer.GetClientAsync(backbone.ClientId)).IsFailure ? await issuer.CreateClientAsync(backbone) : await issuer.UpdateClientAsync(backbone), "The client of the services was not declared");
        await services.GetRequiredService<IAccessProjection>().ReplaceClientGrantsAsync(backbone.ClientId, Space.Shared,
            [.. new[] { AccessOperations.DecisionsRead, AccessOperations.GrantsRead, AccessOperations.GrantsWrite }.Select(operation => Permission.Of(BaseApplication.Code, operation))]);
        Console.WriteLine($"Client {backbone.ClientId} declared.");

        if (token is not null)
        {
            var links = provider.GetRequiredService<IOptions<IdentityOptions>>().Value.Links;
            Console.WriteLine("Open this link once the application runs, and choose the administrator's password there:");
            Console.WriteLine(IdentityLinks.Of(links, null, IdentityLinks.ActivatePath, token));
        }
        return 0;
    }

    private static T Required<T>(Result<T> result, string failure)
        => result.IsSuccess ? result.Value : throw new InvalidOperationException($"{failure}: {result.Error}");
}
