using System.Globalization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Stellaegis.Identity;
using Stellaegis.Messaging;
using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Mails;

/// <summary>
/// The mails of the accounts and of the invitations, through <see cref="IEmailSender"/>: written in the language of the
/// account, else in that of the request, and sent by the relay of the shared space, the platform's.
/// </summary>
/// <remarks>
/// One instance over the scopes it opens: the ports are asked for by services of every lifetime. A mail goes to the outbox:
/// a relay that is down delays it, and keeps nobody from signing in.
/// </remarks>
internal sealed class PlatformMailer(IServiceScopeFactory scopes, IOptions<MailsOptions> options, IOptions<IdentityOptions> identity, ApplicationFrame frame, TimeProvider time)
    : IIdentityMailer, IInvitationSender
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

    private async Task SendAsync(string email, Func<MailTexts, Mail> write, CancellationToken cancellationToken, string? account = null)
    {
        await using var scope = scopes.CreateAsyncScope();
        var person = await scope.ServiceProvider.GetRequiredService<IAuthUserStore>().GetByEmailAsync(Emails.Normalize(account ?? email), cancellationToken).ConfigureAwait(false);
        var texts = MailTexts.In(person?.Locale) ?? MailTexts.In(CultureInfo.CurrentUICulture.Name) ?? MailTexts.In(options.Value.DefaultCulture)!;
        var mail = write(texts);
        var (html, text) = MailLayout.Write(mail, texts, options.Value);
        await scope.ServiceProvider.GetRequiredService<IEmailSender>()
            .SendAsync(Space.Shared, new EmailMessage { To = [new EmailAddress(email)], Subject = mail.Subject, HtmlBody = html, TextBody = text }, cancellationToken).ConfigureAwait(false);
    }
}
