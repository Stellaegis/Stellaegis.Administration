using System.Collections.Concurrent;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Stellaegis.Access;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Issuer;
using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Sample;

/// <summary>The frame of the example: one compartment, the company, and the shared space the platform is administered from.</summary>
public static class SampleFrame
{
    public static readonly Compartment Company = Compartment.Parse("acme");

    public static readonly ApplicationFrame Value = ApplicationFrame.SingleCompartment(Company).WithSharedSpace();
}

/// <summary>
/// The roles the example declares: the operations of the owner of the compartment, a role the registry reserves, and one
/// platform role holding every operation of the catalogue.
/// </summary>
public static class SampleRoles
{
    public const string SuperAdmin = "super_admin";

    public static IReadOnlyList<RoleDeclaration> Declarations(IEnumerable<ModuleDeclaration> modules) =>
    [
        new(RegistryRoles.Owner, RoleScope.Compartment, RoleCategory.Administration, "Propriétaire du compartiment", []),
        new(SuperAdmin, RoleScope.Platform, RoleCategory.Administration, "Super-administrateur",
            modules.SelectMany(module => module.Operations).DistinctBy(operation => operation.Identity, StringComparer.Ordinal).ToList(),
            AssignableRoles.Every(CompartmentRoleSelector.All, allPlatform: true)),
    ];
}

// ── What the host brings to compose the four packages ────────────────────────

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
public sealed class AccessRightsSink(IAccessProjection projection) : IRightsSink
{
    public Task ReplaceMembershipsAsync(string subject, IReadOnlyCollection<Compartment> compartments, CancellationToken cancellationToken = default)
        => projection.ReplaceMembershipsAsync(subject, compartments, cancellationToken);

    public Task ReplaceUserGrantsAsync(string subject, Compartment compartment, IReadOnlyCollection<OperationGrant> grants, CancellationToken cancellationToken = default)
        => projection.ReplaceUserGrantsAsync(subject, compartment, grants.Select(grant => new AccessGrant(grant.Operation, grant.RequiresSecondFactor)).ToList(), cancellationToken);

    public Task ReplaceAdminGrantsAsync(string subject, IReadOnlyCollection<OperationGrant> grants, CancellationToken cancellationToken = default)
        => projection.ReplaceAdminGrantsAsync(subject, grants.Select(grant => new AccessGrant(grant.Operation, grant.RequiresSecondFactor)).ToList(), cancellationToken);

    public Task RemoveCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => projection.RemoveCompartmentAsync(compartment, cancellationToken);

    public Task RemoveSubjectAsync(string subject, CancellationToken cancellationToken = default)
        => projection.RemoveSubjectAsync(AccessSubject.Person(subject), cancellationToken);
}

/// <summary>The same five methods on the projection routes of Access, when it runs in a process apart.</summary>
public sealed class HttpRightsSink(HttpClient access) : IRightsSink
{
    public Task ReplaceMembershipsAsync(string subject, IReadOnlyCollection<Compartment> compartments, CancellationToken cancellationToken = default)
        => PutAsync($"memberships/{Uri.EscapeDataString(subject)}", compartments.Select(compartment => compartment.Value), cancellationToken);

    public Task ReplaceUserGrantsAsync(string subject, Compartment compartment, IReadOnlyCollection<OperationGrant> grants, CancellationToken cancellationToken = default)
        => PutAsync($"user-grants/{Uri.EscapeDataString(subject)}/{compartment.Value}", grants.Select(grant => new AccessGrant(grant.Operation, grant.RequiresSecondFactor)), cancellationToken);

    public Task ReplaceAdminGrantsAsync(string subject, IReadOnlyCollection<OperationGrant> grants, CancellationToken cancellationToken = default)
        => PutAsync($"admin-grants/{Uri.EscapeDataString(subject)}", grants.Select(grant => new AccessGrant(grant.Operation, grant.RequiresSecondFactor)), cancellationToken);

    public Task RemoveCompartmentAsync(Compartment compartment, CancellationToken cancellationToken = default)
        => DeleteAsync($"compartments/{compartment.Value}", cancellationToken);

    public Task RemoveSubjectAsync(string subject, CancellationToken cancellationToken = default)
        => DeleteAsync($"subjects/persons/{Uri.EscapeDataString(subject)}", cancellationToken);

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
/// The mailer of the example: what the pages ask to send goes to the log, where a developer reads the code or
/// the link. A real host implements <see cref="IIdentityMailer"/> on its messaging, with its own wording.
/// </summary>
public sealed class LoggingMailer(ILogger<LoggingMailer> logger) : IIdentityMailer
{
    public Task SendVerificationCodeAsync(string email, string code, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: your verification code is {Code}, valid for {Lifetime}", email, code, lifetime);
        return Task.CompletedTask;
    }

    public Task SendLoginCodeAsync(string email, string code, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: your login code is {Code}, valid for {Lifetime}", email, code, lifetime);
        return Task.CompletedTask;
    }

    public Task SendPasswordResetLinkAsync(string email, Uri link, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: reset your password at {Link}, valid for {Lifetime}", email, link, lifetime);
        return Task.CompletedTask;
    }

    public Task SendActivationLinkAsync(string email, Uri link, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: activate your account at {Link}, valid for {Lifetime}", email, link, lifetime);
        return Task.CompletedTask;
    }

    public Task SendAccountAlreadyExistsAsync(string email, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: someone tried to register this address, which has an account already", email);
        return Task.CompletedTask;
    }

    public Task SendEmailChangedAsync(string previousEmail, string newEmail, Uri revertLink, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: your address became {NewEmail}; not you? undo it at {Link}, valid for {Lifetime}", previousEmail, newEmail, revertLink, lifetime);
        return Task.CompletedTask;
    }

    public Task SendEmailChangeApprovalAsync(string previousEmail, string newEmail, Uri approvalLink, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: approve the change of your address to {NewEmail} at {Link}, valid for {Lifetime}", previousEmail, newEmail, approvalLink, lifetime);
        return Task.CompletedTask;
    }

    public Task SendAccountLockedAsync(string email, DateTimeOffset until, CancellationToken cancellationToken = default)
    {
        logger.LogWarning("MAIL to {Email}: your account is locked after failed attempts, until {Until}", email, until);
        return Task.CompletedTask;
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
            case UserSecurityStampRenewedEvent renewed:
                using (var scope = scopes.CreateScope())
                {
                    var subject = renewed.UserUniqueId.ToString("N");
                    var revoked = await scope.ServiceProvider.GetRequiredService<ITokenRevoker>().RevokeSubjectAsync(subject, cancellationToken);
                    logger.LogInformation("Security stamp of {Subject} renewed ({Reason}): {Count} token(s) revoked", subject, renewed.Reason, revoked);
                }
                break;
        }
        logger.LogInformation("Event {Event}", @event);
        await bus.PublishAsync(@event, cancellationToken);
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
