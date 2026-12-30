using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Stellaegis.Identity;
using Stellaegis.Primitives;
using Stellaegis.Primitives.Hosting;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Mails;

/// <summary>Registers the mails of the platform.</summary>
public static class MailsServiceCollectionExtensions
{
    /// <summary>
    /// Sends what the accounts and the invitations have to send — the ports <see cref="IIdentityMailer"/> and
    /// <see cref="IInvitationSender"/> — through Stellaegis.Messaging, which the host registers with its transport and the
    /// source of its configuration. A port the host answered before is kept: that is how it writes its own words.
    /// <code>
    /// builder.Services.AddStellaegisEmail(builder.Configuration);
    /// builder.Services.AddStellaegisMailKitTransport();
    /// builder.Services.AddStellaegisEmailVaultConfiguration(builder.Configuration);
    /// builder.Services.AddStellaegisAdministrationMails(builder.Configuration);
    /// </code>
    /// </summary>
    /// <remarks>
    /// The mails are those of the platform: the frame declares a shared space, whose relay sends them. Without a relay,
    /// Stellaegis.Messaging writes them to the log, links included.
    /// </remarks>
    public static IServiceCollection AddStellaegisAdministrationMails(this IServiceCollection services, IConfiguration configuration, string sectionName = MailsOptions.SectionName)
    {
        Guard.NotNull(services);
        Guard.NotNull(configuration);
        Guard.NotWhiteSpace(sectionName);
        services.AddStellaegisOptions<MailsOptions>(configuration, sectionName);
        services.TryAddSingleton(TimeProvider.System);
        services.TryAddSingleton<PlatformMailer>();
        services.TryAddSingleton<IIdentityMailer>(provider => provider.GetRequiredService<PlatformMailer>());
        services.TryAddSingleton<IInvitationSender>(provider => provider.GetRequiredService<PlatformMailer>());
        return services;
    }
}
