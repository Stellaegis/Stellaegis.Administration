using System.Collections.Concurrent;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Stellaegis.Access;
using Stellaegis.Access.AspNetCore;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Issuer;
using Stellaegis.Messaging;
using Stellaegis.Messaging.Configuration;
using Stellaegis.Messaging.Outbox;
using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Sample;

/// <summary>
/// The frame of the example: one compartment, the company, or several, its clients (<c>Sample:ManyCompartments</c>), and the
/// shared space the platform is administered from. The installation creates the first one in both.
/// </summary>
public static class SampleFrame
{
    public static readonly Compartment Company = Compartment.Parse("acme");

    public static ApplicationFrame From(IConfiguration configuration)
        => (configuration.GetValue<bool>("Sample:ManyCompartments") ? ApplicationFrame.ManyCompartments() : ApplicationFrame.SingleCompartment(Company)).WithSharedSpace();
}

/// <summary>
/// The applications that share this base. The base is one of them, with the five platform roles the registry provides. The
/// others run elsewhere, and each delivers its manifest: the files of the folder <c>applications</c>, which the installation reads.
/// </summary>
public static class SampleApplications
{
    /// <summary>The base over the modules this host mounts, its roles named in French.</summary>
    public static ApplicationManifest Base(IEnumerable<ModuleDeclaration> modules) => BaseApplication.Manifest("1.0.0", modules, new Dictionary<string, string>
    {
        [PlatformRoles.SuperAdmin] = "Super-administrateur",
        [PlatformRoles.SecurityManager] = "Gestionnaire de la sécurité",
        [PlatformRoles.CompartmentManager] = "Gestionnaire des compartiments",
        [PlatformRoles.ApplicationManager] = "Gestionnaire des applications",
        [PlatformRoles.Support] = "Support",
    }) with
    {
        Names = new Dictionary<string, string> { ["en"] = "Administration", ["fr"] = "Administration" },   // what the screens call it
    };

    /// <summary>The manifests delivered, in the order of their names; one that does not hold stops the installation.</summary>
    public static IReadOnlyList<ApplicationManifest> Delivered(string contentRoot) =>
        [.. Directory.EnumerateFiles(Path.Combine(contentRoot, "applications"), "*.json").Order(StringComparer.Ordinal).Select(Read)];

    private static ApplicationManifest Read(string file)
    {
        var read = ApplicationManifest.Parse(File.ReadAllText(file));
        return read.IsSuccess ? read.Value : throw new InvalidOperationException($"{Path.GetFileName(file)}: {read.Error}");
    }
}

// ── What the host brings to compose the packages ────────────────────────

/// <summary>Reads the actor of a request from the claims of the token this host accepts.</summary>
public static class Callers
{
    /// <summary>
    /// A person by <c>sub</c>, or a client by <c>client_id</c>: the default source of Primitives reads <c>sub</c> and
    /// <c>NameIdentifier</c> only, and would fail the request of a client on a compartmented route.
    /// </summary>
    public static Actor? PersonOrClient(HttpContext http)
    {
        if (http.User.Identity?.IsAuthenticated != true)
            return null;
        var value = http.User.FindFirst("sub")?.Value ?? http.User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? http.User.FindFirst("client_id")?.Value;
        return value is null ? null : Actor.Parse(value);
    }
}

/// <summary>
/// Where the effective rights the registry computes go: the projection of Access, in the same process. One
/// class, one line per method — the two ports have the same shape on purpose; each right carries whether its
/// operation requires a second factor, which Access asks the session for.
/// </summary>
public sealed class AccessRightsSink(IAccessProjection projection) : IBatchRightsSink, ISuspendingRightsSink
{
    public Task ReplaceMembershipsAsync(string subject, IReadOnlyCollection<Compartment> compartments, CancellationToken cancellationToken = default)
        => projection.ReplaceMembershipsAsync(subject, compartments, cancellationToken);

    public Task ReplaceMembershipsAsync(IReadOnlyCollection<PersonMemberships> snapshots, CancellationToken cancellationToken = default)
        => projection.ReplaceMembershipsAsync([.. snapshots.Select(person => new MembershipSnapshot(person.Subject, person.Compartments))], cancellationToken);

    public Task ReplaceUserGrantsAsync(string subject, Compartment compartment, IReadOnlyCollection<PermissionGrant> grants, CancellationToken cancellationToken = default)
        => projection.ReplaceUserGrantsAsync(subject, compartment, Granted(grants), cancellationToken);

    public Task ReplaceUserGrantsAsync(IReadOnlyCollection<PersonGrants> snapshots, CancellationToken cancellationToken = default)
        => projection.ReplaceUserGrantsAsync([.. snapshots.Select(person => new UserGrantSnapshot(person.Subject, person.Compartment, Granted(person.Grants)))], cancellationToken);

    public Task ReplaceAdminGrantsAsync(string subject, IReadOnlyCollection<PermissionGrant> grants, CancellationToken cancellationToken = default)
        => projection.ReplaceAdminGrantsAsync(subject, Granted(grants), cancellationToken);

    public Task SuspendCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => projection.SuspendCompartmentAsync(compartment, cancellationToken);

    public Task ResumeCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => projection.ResumeCompartmentAsync(compartment, cancellationToken);

    public Task<bool> IsCompartmentSuspendedAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => projection.IsCompartmentSuspendedAsync(compartment, cancellationToken);

    public Task RemoveCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => projection.RemoveCompartmentAsync(compartment, cancellationToken);

    public Task RemoveSubjectAsync(string subject, CancellationToken cancellationToken = default)
        => projection.RemoveSubjectAsync(AccessSubject.Person(subject), cancellationToken);

    private static List<AccessGrant> Granted(IReadOnlyCollection<PermissionGrant> grants)
        => [.. grants.Select(grant => new AccessGrant(grant.Permission, grant.RequiresSecondFactor))];
}

/// <summary>The same methods on the projection routes of Access, when it runs in a process apart.</summary>
public sealed class HttpRightsSink(HttpClient access) : IBatchRightsSink, ISuspendingRightsSink
{
    public Task ReplaceMembershipsAsync(string subject, IReadOnlyCollection<Compartment> compartments, CancellationToken cancellationToken = default)
        => PutAsync($"memberships/{Uri.EscapeDataString(subject)}", compartments.Select(compartment => compartment.Value), cancellationToken);

    public Task ReplaceMembershipsAsync(IReadOnlyCollection<PersonMemberships> snapshots, CancellationToken cancellationToken = default)
        => PutAsync("memberships", snapshots.Select(person => new ProjectedMemberships(person.Subject, [.. person.Compartments.Select(compartment => compartment.Value)])), cancellationToken);

    public Task ReplaceUserGrantsAsync(string subject, Compartment compartment, IReadOnlyCollection<PermissionGrant> grants, CancellationToken cancellationToken = default)
        => PutAsync($"user-grants/{Uri.EscapeDataString(subject)}/{compartment.Value}", grants.Select(Projected), cancellationToken);

    public Task ReplaceUserGrantsAsync(IReadOnlyCollection<PersonGrants> snapshots, CancellationToken cancellationToken = default)
        => PutAsync("user-grants", snapshots.Select(person => new ProjectedUserGrants(person.Subject, person.Compartment.Value, [.. person.Grants.Select(Projected)])), cancellationToken);

    public Task ReplaceAdminGrantsAsync(string subject, IReadOnlyCollection<PermissionGrant> grants, CancellationToken cancellationToken = default)
        => PutAsync($"admin-grants/{Uri.EscapeDataString(subject)}", grants.Select(Projected), cancellationToken);

    public async Task SuspendCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
    {
        using var response = await access.PutAsync(Suspension(compartment), content: null, cancellationToken);
        response.EnsureSuccessStatusCode();
    }

    public Task ResumeCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => DeleteAsync(Suspension(compartment), cancellationToken);

    public Task<bool> IsCompartmentSuspendedAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => access.GetFromJsonAsync<bool>(Suspension(compartment), cancellationToken);

    public Task RemoveCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => DeleteAsync($"compartments/{compartment.Value}", cancellationToken);

    public Task RemoveSubjectAsync(string subject, CancellationToken cancellationToken = default)
        => DeleteAsync($"subjects/persons/{Uri.EscapeDataString(subject)}", cancellationToken);

    private static string Suspension(Compartment compartment) => $"compartments/{compartment.Value}/suspension";

    private static ProjectedGrant Projected(PermissionGrant grant) => new(grant.Permission.Application, grant.Permission.Operation, grant.RequiresSecondFactor);

    private async Task PutAsync<T>(string path, IEnumerable<T> snapshot, CancellationToken cancellationToken)
    {
        using var response = await access.PutAsJsonAsync(path, snapshot, cancellationToken);
        response.EnsureSuccessStatusCode();
    }

    private async Task DeleteAsync(string path, CancellationToken cancellationToken)
    {
        using var response = await access.DeleteAsync(path, cancellationToken);
        response.EnsureSuccessStatusCode();
    }
}

/// <summary>
/// Where the events of the modules arrive, in the process that publishes them: what an event has the host write is
/// written here, then the event goes to the bus, which tells every process (<see cref="Bus"/>). This is where the host
/// wires the four packages together, as the doctrine asks of a host — a module subscribes to nothing, it offers explicit
/// operations the host calls:
/// <list type="bullet">
///   <item>an account registered in Identity is recorded in the registry's directory, by the person themselves;</item>
///   <item>an account blocked is deactivated in the registry — which withdraws its rights from Access through the
///   sink —, and every token the issuer gave it is revoked;</item>
///   <item>an account unblocked is reactivated;</item>
///   <item>a name or an address changed is copied into the directory, where the members of a compartment are searched;</item>
///   <item>whatever renews the security stamp of the account — a password, an address, a second factor, a block —
///   revokes every token the issuer gave it: the refresh tokens are refused by the stamp already, and the access
///   tokens are cut at once rather than at their expiration.</item>
/// </list>
/// </summary>
public sealed class SampleEventPublisher(IEventPublisher bus, BlockedAccounts accounts, IServiceScopeFactory scopes, ILogger<SampleEventPublisher> logger) : IEventPublisher
{
    /// <summary>The actor the host records the facts of Identity under, in the registry.</summary>
    private static readonly Actor Identity = Actor.Job("identity");

    public async Task PublishAsync<TEvent>(TEvent @event, CancellationToken cancellationToken = default) where TEvent : IEvent
    {
        switch (@event)
        {
            case UserRegisteredEvent registered:
                using (var scope = scopes.CreateScope())
                {
                    var subject = registered.UserUniqueId.ToString("N");
                    var recorded = await scope.ServiceProvider.GetRequiredService<IUserDirectory>()
                        .RecordAsync(subject, registered.Email, registered.DisplayName, Actor.Parse(subject), cancellationToken);
                    logger.LogInformation("Account {Subject} registered: recorded in the directory ({Outcome})", subject, recorded.IsSuccess ? "ok" : recorded.Error);
                }
                break;
            case UserBlockedEvent blocked:
                accounts.Block(blocked.UserUniqueId);   // here without waiting for the bus, which tells the others
                using (var scope = scopes.CreateScope())
                {
                    var subject = blocked.UserUniqueId.ToString("N");
                    await scope.ServiceProvider.GetRequiredService<IUserDirectory>().DeactivateAsync(subject, Identity, cancellationToken);
                    var revoked = await scope.ServiceProvider.GetRequiredService<ITokenRevoker>().RevokeSubjectAsync(subject, cancellationToken);
                    logger.LogInformation("Account {Subject} blocked: deactivated in the directory, {Count} token(s) revoked", subject, revoked);
                }
                break;
            case UserUnblockedEvent unblocked:
                accounts.Unblock(unblocked.UserUniqueId);
                using (var scope = scopes.CreateScope())
                    await scope.ServiceProvider.GetRequiredService<IUserDirectory>().ReactivateAsync(unblocked.UserUniqueId.ToString("N"), Identity, cancellationToken);
                break;
            case UserProfileChangedEvent changed:
                using (var scope = scopes.CreateScope())
                    await CopyAsync(scope.ServiceProvider, changed.UserUniqueId, cancellationToken);
                break;
            case UserSecurityStampRenewedEvent renewed:
                using (var scope = scopes.CreateScope())
                {
                    // Whatever the reason: a link that undoes a change of address resets the password too, and says so.
                    await CopyAsync(scope.ServiceProvider, renewed.UserUniqueId, cancellationToken);
                    var subject = renewed.UserUniqueId.ToString("N");
                    var revoked = await scope.ServiceProvider.GetRequiredService<ITokenRevoker>().RevokeSubjectAsync(subject, cancellationToken);
                    logger.LogInformation("Security stamp of {Subject} renewed ({Reason}): {Count} token(s) revoked", subject, renewed.Reason, revoked);
                }
                break;
        }
        logger.LogInformation("Event {Event}", @event);
        await bus.PublishAsync(@event, cancellationToken);
    }

    // The account is read rather than the event: none carries a new address, and one that arrives late would write an old name.
    private async Task CopyAsync(IServiceProvider services, Guid account, CancellationToken cancellationToken)
    {
        var directory = services.GetRequiredService<IUserDirectory>();
        var subject = account.ToString("N");
        var known = await directory.GetAsync(subject, cancellationToken);
        if (known.IsFailure || await services.GetRequiredService<IAuthUserStore>().GetByUniqueIdAsync(account, cancellationToken) is not { } user)
            return;
        if (known.Value.Email == user.Email && known.Value.DisplayName == user.DisplayName)
            return;
        var recorded = await directory.RecordAsync(subject, user.Email, user.DisplayName, Identity, cancellationToken);
        logger.LogInformation("Account {Subject}: name and address copied into the directory ({Outcome})", subject, recorded.IsSuccess ? "ok" : recorded.Error);
    }
}

/// <summary>
/// Sends a mail before it answers, in place of the outbox: a verb ends its process, and no worker of the outbox runs in it. A
/// relay that refuses the mail fails the act that sent it, which stays to be validated.
/// </summary>
internal sealed class SentAtOnce(IServiceScopeFactory scopes) : IMessageOutbox
{
    public async Task<Guid> EnqueueAsync(Space space, EmailMessage message, string? transportName, CancellationToken cancellationToken = default)
    {
        await using var scope = scopes.CreateAsyncScope();
        // Read a moment ago by the sender, which writes the mail to the log instead when there is no relay.
        var relays = await scope.ServiceProvider.GetRequiredService<IEmailConfigResolver>().ResolveAsync(space, cancellationToken);
        var relay = relays!.Transports[transportName ?? "default"];
        await scope.ServiceProvider.GetRequiredService<IEmailTransport>().SendAsync(new ResolvedTransport
        {
            Host = relay.Host, Port = relay.Port, Security = relay.Security, Auth = relay.Auth, Credentials = relay.Credentials, EnvelopeFrom = relay.EnvelopeFrom,
        }, message, cancellationToken);
        return Guid.NewGuid();
    }
}

/// <summary>
/// The scheme a request is authenticated by: the bearer for a bearer token and for every call of the API — so that
/// an API call without a token is answered 401, not sent to the login page —, the cookie for everything else, a
/// person on the pages or the browser of the native flow on <c>/connect/authorize</c>.
/// </summary>
public static class SampleSchemes
{
    public const string Name = "Sample";

    public static string Select(HttpContext context)
        => context.Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
            || context.Request.Path.StartsWithSegments("/api")
            ? JwtBearerDefaults.AuthenticationScheme
            : IdentityCookie.Scheme;
}
