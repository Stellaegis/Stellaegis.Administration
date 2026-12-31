using System.Security.Claims;
using Stellaegis.Access;
using Stellaegis.Access.Client;
using Stellaegis.Backplane;
using Stellaegis.Backplane.Client;
using Stellaegis.Backplane.Server;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Issuer;
using Stellaegis.Issuer.Client;
using Stellaegis.Messaging.Secrets;
using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Sample;

/// <summary>
/// The bus between the processes, or within the only one: what a process keeps in memory — the accounts blocked, the
/// tokens revoked, the relay of the mails, the yes of Access — hears at once of what another wrote. What an event has the host write is not here
/// but in <see cref="SampleEventPublisher"/>, where the event is born, so that nothing written depends on the bus.
/// </summary>
public static class Bus
{
    /// <summary>The events of the modules, each with its name on the wire, to every process.</summary>
    public static void Declare(BackplaneBuilder events) => events
        .Register<UserRegisteredEvent>("identity.user_registered", _ => Recipient.All)
        .Register<UserProfileChangedEvent>("identity.user_profile_changed", _ => Recipient.All)
        .Register<UserPasswordChangedEvent>("identity.user_password_changed", _ => Recipient.All)
        .Register<UserSecurityStampRenewedEvent>("identity.user_security_stamp_renewed", _ => Recipient.All)
        .Register<UserBlockedEvent>("identity.user_blocked", _ => Recipient.All)
        .Register<UserUnblockedEvent>("identity.user_unblocked", _ => Recipient.All)
        .Register<TokenRevokedEvent>("issuer.token_revoked", _ => Recipient.All)
        .Register<GrantsChangedEvent>("access.grants_changed", _ => Recipient.All)
        .Register<MembershipsChangedEvent>("access.memberships_changed", _ => Recipient.All)
        .Register<PersonsChangedEvent>("access.persons_changed", _ => Recipient.All)
        .Register<CompartmentRemovedEvent>("access.compartment_removed", _ => Recipient.All)
        .Register<SubjectRemovedEvent>("access.subject_removed", _ => Recipient.All)
        .Register<CompartmentChangedEvent>("registry.compartment_changed", _ => Recipient.All)
        .Register<OwnershipChangedEvent>("registry.ownership_changed", _ => Recipient.All)
        .Register<InvitationAcceptedEvent>("registry.invitation_accepted", _ => Recipient.All)
        .Register<ActProposedEvent>("registry.act_proposed", _ => Recipient.All)
        .Register<PendingActClosedEvent>("registry.pending_act_closed", _ => Recipient.All)
        .Register<UserChangedEvent>("registry.user_changed", _ => Recipient.All)
        .Register<ApplicationInstalledEvent>("registry.application_installed", _ => Recipient.All)
        .Register<RoleChangedEvent>("registry.role_changed", _ => Recipient.All)
        .Register<MembershipChangedEvent>("registry.membership_changed", _ => Recipient.All)
        .Register<RightsChangedEvent>("registry.rights_changed", _ => Recipient.All)
        .Register<PersonsRightsChangedEvent>("registry.persons_rights_changed", _ => Recipient.All)
        .Register<MessagingConfigChangedEvent>("messaging.config_changed", _ => Recipient.All);

    /// <summary>Subscribes what this process keeps in memory to the events that change it.</summary>
    public static void Connect(IServiceProvider services)
    {
        var bus = services.GetRequiredService<IEventBus>();
        var accounts = services.GetRequiredService<BlockedAccounts>();
        bus.Subscribe<UserBlockedEvent>((blocked, _) => Do(() => accounts.Block(blocked.UserUniqueId)));
        bus.Subscribe<UserUnblockedEvent>((unblocked, _) => Do(() => accounts.Unblock(unblocked.UserUniqueId)));
        var tokens = services.GetRequiredService<RevokedTokens>();
        bus.Subscribe<TokenRevokedEvent>((revoked, _) => Do(() => tokens.Revoke(revoked.TokenId, revoked.ExpiresAt)));
        // The relay set from the screens, through the routes: the authority sends its next mail by it.
        var relays = services.GetRequiredService<IMessagingConfigCache>();
        bus.Subscribe<MessagingConfigChangedEvent>((changed, _) => Do(() => relays.Invalidate(changed)));

        // With Access in the process, each decision reads its tables: there is no cache to tell.
        if (services.GetService<AccessDecisionCache>() is not { } decisions)
            return;
        bus.Subscribe<GrantsChangedEvent>((changed, _) => Do(() => decisions.Invalidate(changed)));
        bus.Subscribe<MembershipsChangedEvent>((changed, _) => Do(() => decisions.Invalidate(changed)));
        bus.Subscribe<PersonsChangedEvent>((changed, _) => Do(() => decisions.Invalidate(changed)));
        bus.Subscribe<CompartmentRemovedEvent>((removed, _) => Do(() => decisions.Invalidate(removed)));
        bus.Subscribe<SubjectRemovedEvent>((removed, _) => Do(() => decisions.Invalidate(removed)));
    }

    private static Task Do(Action action)
    {
        action();
        return Task.CompletedTask;
    }
}

/// <summary>The token a process presents to the hub: its own, for the scope of the bus.</summary>
public sealed class BusToken(M2MTokenProvider tokens) : IBackplaneTokenProvider
{
    public async ValueTask<string?> GetTokenAsync(CancellationToken cancellationToken = default) => await tokens.GetTokenAsync("backplane", cancellationToken);
}

/// <summary>Who hears what: a service of the example, whose token carries the audience of the bus, hears everything.</summary>
public sealed class ServicesHearAll : IBackplaneMembershipPolicy
{
    public Task<bool> CanJoinAsync(ClaimsPrincipal user, Recipient recipient, CancellationToken cancellationToken = default)
        => Task.FromResult(user.Identity?.IsAuthenticated == true);
}
