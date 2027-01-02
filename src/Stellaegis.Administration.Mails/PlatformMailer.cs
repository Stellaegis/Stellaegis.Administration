using System.Globalization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Stellaegis.Identity;
using Stellaegis.Messaging;
using Stellaegis.Messaging.Configuration;
using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Mails;

/// <summary>
/// The mails of the accounts and of the invitations, through <see cref="IEmailSender"/>, and the notice of a change of relay,
/// which Stellaegis.Messaging sends through the former one: written in the language of the
/// account, else in that of the request, and sent by the relay of the shared space, the platform's.
/// </summary>
/// <remarks>
/// One instance over the scopes it opens: the ports are asked for by services of every lifetime. A mail goes to the outbox:
/// a relay that is down delays it, and keeps nobody from signing in.
/// </remarks>
internal sealed class PlatformMailer(IServiceScopeFactory scopes, IOptions<MailsOptions> options, IOptions<IdentityOptions> identity, ApplicationFrame frame, TimeProvider time)
    : IIdentityMailer, IInvitationSender, IRelayChangeNotice
{
    // The page of Stellaegis.Identity.Server that accepts an invitation.
    private const string InvitationPath = "/invitation";

    private string Application => options.Value.ApplicationName;

    public Task SendVerificationCodeAsync(string email, string code, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.VerificationCode(Application, code, lifetime), cancellationToken);

    public Task SendLoginCodeAsync(string email, string code, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.LoginCode(Application, code, lifetime), cancellationToken);

    public Task SendPasswordResetLinkAsync(string email, Uri link, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.PasswordReset(Application, link, lifetime), cancellationToken);

    public Task SendActivationLinkAsync(string email, Uri link, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.Activation(Application, link, lifetime), cancellationToken);

    public Task SendAccountAlreadyExistsAsync(string email, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.AccountAlreadyExists(Application), cancellationToken);

    public Task SendEmailChangedAsync(string previousEmail, string newEmail, Uri revertLink, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(previousEmail, texts => texts.EmailChanged(Application, newEmail, revertLink, lifetime), cancellationToken, account: newEmail);

    public Task SendEmailChangeApprovalAsync(string previousEmail, string newEmail, Uri approvalLink, TimeSpan lifetime, CancellationToken cancellationToken = default)
        => SendAsync(previousEmail, texts => texts.EmailChangeApproval(Application, newEmail, approvalLink, lifetime), cancellationToken);

    public Task SendAccountLockedAsync(string email, DateTimeOffset until, CancellationToken cancellationToken = default)
        => SendAsync(email, texts => texts.AccountLocked(Application, until - time.GetUtcNow()), cancellationToken);

    public Task SendAsync(InvitationMessage message, CancellationToken cancellationToken = default)
    {
        Guard.NotNull(message);
        var pages = identity.Value.Links.PublicBase?.ToString().TrimEnd('/')
            ?? throw new InvalidOperationException($"An invitation is sent with the address of the page that accepts it: set {IdentityOptions.SectionName}:{nameof(IdentityOptions.Links)}:{nameof(LinkOptions.PublicBaseUrl)}.");
        var link = new Uri($"{pages}{InvitationPath}?token={Uri.EscapeDataString(message.Token)}", UriKind.Absolute);
        var lifetime = message.ExpiresAt - time.GetUtcNow();
        // No compartment: the invitation of an operator, to the platform.
        if (message.Compartment is null)
            return SendAsync(message.Email, texts => texts.OperatorInvitation(Application, link, lifetime), cancellationToken);
        // With one compartment, nothing speaks of compartments: the person joins the application.
        var place = frame.Compartments == CompartmentCount.Many ? message.CompartmentName : null;
        return SendAsync(message.Email, texts => texts.Invitation(Application, place, link, lifetime), cancellationToken);
    }

    /// <summary>One message for each active person whose platform role lets them change the relay, the author included.</summary>
    public async Task<IReadOnlyList<EmailMessage>> WriteAsync(RelayChange change, CancellationToken cancellationToken = default)
    {
        Guard.NotNull(change);
        await using var scope = scopes.CreateAsyncScope();
        var services = scope.ServiceProvider;
        var directory = services.GetRequiredService<IUserDirectory>();
        var write = Permission.Of(BaseApplication.Code, MessagingOperations.Write);
        var holding = (await services.GetRequiredService<IRoles>().ListAsync(RoleScope.Platform, cancellationToken).ConfigureAwait(false))
            .Where(role => role.Permissions.Contains(write)).Select(role => role.Name).ToHashSet(StringComparer.Ordinal);

        // A job changes it too, and is in no directory.
        var author = Guid.TryParse(change.Actor.Value, out _) && await directory.GetAsync(change.Actor.Value, cancellationToken).ConfigureAwait(false) is { IsSuccess: true, Value: var known }
            ? $"{known.DisplayName} ({known.Email})"
            : change.Actor.Value;
        var messages = new List<EmailMessage>();
        foreach (var (subject, roles) in await services.GetRequiredService<IOperators>().ListAsync(cancellationToken).ConfigureAwait(false))
        {
            if (!roles.Any(holding.Contains)
                || await directory.GetAsync(subject, cancellationToken).ConfigureAwait(false) is not { IsSuccess: true, Value: { Status: UserStatus.Active } administrator })
                continue;
            messages.Add(await ComposeAsync(services, administrator.Email, administrator.Email,
                texts => texts.RelayChanged(Application, author, change.At, ServerOf(change.Former)!, ServerOf(change.Current)), cancellationToken).ConfigureAwait(false));
        }
        return messages;

        // The transport every mail takes unless it names another.
        static string? ServerOf(MessagingConfig? config) => config is null ? null : config.Transports.TryGetValue("default", out var transport) ? transport.Host : "?";
    }

    private async Task SendAsync(string email, Func<MailTexts, Mail> write, CancellationToken cancellationToken, string? account = null)
    {
        await using var scope = scopes.CreateAsyncScope();
        var message = await ComposeAsync(scope.ServiceProvider, email, account ?? email, write, cancellationToken).ConfigureAwait(false);
        await scope.ServiceProvider.GetRequiredService<IEmailSender>().SendAsync(Space.Shared, message, cancellationToken).ConfigureAwait(false);
    }

    private async Task<EmailMessage> ComposeAsync(IServiceProvider services, string email, string account, Func<MailTexts, Mail> write, CancellationToken cancellationToken)
    {
        var person = await services.GetRequiredService<IAuthUserStore>().GetByEmailAsync(Emails.Normalize(account), cancellationToken).ConfigureAwait(false);
        var texts = MailTexts.In(person?.Locale) ?? MailTexts.In(CultureInfo.CurrentUICulture.Name) ?? MailTexts.In(options.Value.DefaultCulture)!;
        var mail = write(texts);
        var (html, text) = MailLayout.Write(mail, texts, options.Value);
        return new EmailMessage { To = [new EmailAddress(email)], Subject = mail.Subject, HtmlBody = html, TextBody = text };
    }
}
