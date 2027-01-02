using System.Globalization;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Stellaegis.Administration.Mails;
using Stellaegis.Identity;
using Stellaegis.Messaging;
using Stellaegis.Messaging.Configuration;
using Stellaegis.Primitives;
using Stellaegis.Primitives.Hosting;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Tests;

/// <summary>The mails, from the ports of the accounts and of the invitations to what the relay is given.</summary>
public sealed class MailsTests
{
    private static readonly Uri Link = new("https://identity.example.test/page?token=a%2Bb&x=1");

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static (ServiceProvider Services, Outgoing Sent) Build(string application = "Acme", ApplicationFrame? frame = null, string? pages = "https://identity.example.test/", bool registry = false)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(
        [
            KeyValuePair.Create("Stellaegis:Administration:Mails:ApplicationName", (string?)application),
            KeyValuePair.Create("Stellaegis:Identity:Links:PublicBaseUrl", pages),
            KeyValuePair.Create("Stellaegis:Identity:PasswordHasher:Pepper", (string?)"test"),
            KeyValuePair.Create("Stellaegis:Identity:Mfa:SecretKeys:Keys:1", (string?)"test"),
        ]).Build();
        var sent = new Outgoing();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddStellaegisFrame(frame ?? ApplicationFrame.SingleCompartment("acme").WithSharedSpace());
        services.AddStellaegisAdministrationMails(configuration);   // before the in-memory mailer of the accounts, which gives way
        services.AddStellaegisIdentityInMemory(configuration);
        if (registry)
            services.AddStellaegisRegistryInMemory();
        services.AddScoped<IEmailSender>(_ => sent);
        return (services.BuildServiceProvider(validateScopes: true), sent);
    }

    /// <summary>Every mail of the accounts, by what the port calls it.</summary>
    private static async Task SendAllAsync(ServiceProvider services, string to)
    {
        var mailer = services.GetRequiredService<IIdentityMailer>();
        await mailer.SendVerificationCodeAsync(to, "123456", TimeSpan.FromMinutes(15), Ct);
        await mailer.SendLoginCodeAsync(to, "123456", TimeSpan.FromMinutes(10), Ct);
        await mailer.SendPasswordResetLinkAsync(to, Link, TimeSpan.FromHours(1), Ct);
        await mailer.SendActivationLinkAsync(to, Link, TimeSpan.FromDays(7), Ct);
        await mailer.SendAccountAlreadyExistsAsync(to, Ct);
        await mailer.SendEmailChangedAsync(to, "new@example.test", Link, TimeSpan.FromDays(3), Ct);
        await mailer.SendEmailChangeApprovalAsync(to, "new@example.test", Link, TimeSpan.FromHours(24), Ct);
        await mailer.SendAccountLockedAsync(to, DateTimeOffset.UtcNow.AddMinutes(15), Ct);
        await services.GetRequiredService<IInvitationSender>().SendAsync(
            new InvitationMessage(to, "t+k", DateTimeOffset.UtcNow.AddDays(7), Compartment.Parse("acme"), "Acme <SA>"), Ct);
        await services.GetRequiredService<IInvitationSender>().SendAsync(new InvitationMessage(to, "o+p", DateTimeOffset.UtcNow.AddDays(7), null, null), Ct);
    }

    [Theory]
    [InlineData("fr-FR", "fr", "7 jours", "1 heure", "15 minutes", "1 jour")]
    [InlineData("en-GB", "en", "7 days", "1 hour", "15 minutes", "1 day")]
    [InlineData("de-DE", "en", "7 days", "1 hour", "15 minutes", "1 day")]
    public async Task Every_mail_says_who_writes_what_to_do_and_for_how_long(string culture, string language, string week, string hour, string quarter, string day)
    {
        var (services, sent) = Build();
        await using var provider = services;
        await InCultureAsync(culture, () => SendAllAsync(services, "jane@example.test"));

        Assert.Equal(10, sent.Mails.Count);
        Assert.All(sent.Mails, mail =>
        {
            Assert.Equal(Space.Shared, mail.Space);
            Assert.Null(mail.Message.From);   // the relay of the platform has its own sender
            Assert.Equal("jane@example.test", Assert.Single(mail.Message.To).Address);
            Assert.StartsWith("Acme", mail.Message.Subject);
            Assert.Contains($"<html lang=\"{language}\">", mail.Message.HtmlBody);
            Assert.DoesNotContain("123456", mail.Message.Subject);   // a locked phone shows the subject
        });
        Assert.Equal(10, sent.Mails.Select(mail => mail.Message.Subject).Distinct().Count());
        string[] durations = [quarter, "10 minutes", hour, week, "", "3 ", day, quarter, week, week];
        for (var i = 0; i < 10; i++)
            Assert.Contains(durations[i], sent.Mails[i].Message.TextBody);
        foreach (var i in new[] { 2, 3, 5, 6 })
        {
            Assert.Contains(Link.AbsoluteUri, sent.Mails[i].Message.TextBody);
            Assert.Contains("href=\"https://identity.example.test/page?token=a%2Bb&amp;x=1\"", sent.Mails[i].Message.HtmlBody);
        }
        Assert.Contains("https://identity.example.test/invitation?token=t%2Bk", sent.Mails[8].Message.TextBody);
        Assert.Contains("https://identity.example.test/invitation?token=o%2Bp", sent.Mails[9].Message.TextBody);
        Assert.Contains("new@example.test", sent.Mails[5].Message.TextBody);
    }

    [Fact]
    public async Task The_language_of_the_account_wins_over_that_of_the_request()
    {
        var (services, sent) = Build();
        await using var provider = services;
        await services.GetRequiredService<IAuthUserStore>().CreateAsync(new AuthUser { UserUniqueId = Guid.NewGuid(), Email = "jane@example.test", DisplayName = "Jane", Locale = "fr-CA", CreatedBy = Actor.Job("test"), ModifiedBy = Actor.Job("test") }, Ct);

        await InCultureAsync("en-GB", async () =>
        {
            var mailer = services.GetRequiredService<IIdentityMailer>();
            await mailer.SendLoginCodeAsync("Jane@Example.test", "123456", TimeSpan.FromMinutes(10), Ct);
            // The account carries its new address by then: the person is found under it, and written to at the one they left.
            await mailer.SendEmailChangedAsync("former@example.test", "jane@example.test", Link, TimeSpan.FromDays(3), Ct);
            await mailer.SendLoginCodeAsync("john@example.test", "123456", TimeSpan.FromMinutes(10), Ct);
        });

        Assert.Equal(["fr", "fr", "en"], sent.Mails.Select(mail => mail.Message.HtmlBody.Contains("lang=\"fr\"") ? "fr" : "en"));
        Assert.Equal("former@example.test", sent.Mails[1].Message.To[0].Address);
    }

    [Fact]
    public async Task An_invitation_names_the_compartment_only_when_there_are_several()
    {
        var (one, alone) = Build();
        var (many, several) = Build(frame: ApplicationFrame.ManyCompartments().WithSharedSpace());
        await using var first = one;
        await using var second = many;

        await SendAllAsync(one, "jane@example.test");
        await SendAllAsync(many, "jane@example.test");

        Assert.DoesNotContain("Acme <SA>", alone.Mails[8].Message.TextBody);
        Assert.Contains("Acme <SA>", several.Mails[8].Message.TextBody);
        Assert.Contains("Acme &lt;SA&gt;", several.Mails[8].Message.HtmlBody);
        Assert.DoesNotContain("<SA>", several.Mails[8].Message.HtmlBody);
    }

    private static readonly Actor Installer = Actor.Job("install");

    private static RelayChange Change(Actor by, string? current) => new(Space.Shared, by, new DateTimeOffset(2027, 1, 2, 10, 20, 0, TimeSpan.FromHours(1)),
        Relay("former.example.test"), current is null ? null : Relay(current));

    private static MessagingConfig Relay(string host) => new() { Transports = new Dictionary<string, TransportConfig> { ["default"] = new() { Host = host } } };

    /// <summary>Somebody of the directory, with the account that says their language, and the platform roles given.</summary>
    private static async Task<Actor> PersonAsync(IServiceProvider services, string name, string? locale, params string[] roles)
    {
        var (id, email) = (Guid.NewGuid(), $"{name.ToLowerInvariant()}@example.test");
        await services.GetRequiredService<IAuthUserStore>().CreateAsync(new AuthUser { UserUniqueId = id, Email = email, DisplayName = name, Locale = locale, CreatedBy = Installer, ModifiedBy = Installer }, Ct);
        Assert.True((await services.GetRequiredService<IUserDirectory>().RecordAsync(id.ToString("N"), email, name, Installer, Ct)).IsSuccess);
        foreach (var role in roles)
            Assert.True((await services.GetRequiredService<IOperators>().AssignAsync(id.ToString("N"), role, Installer, Ct)).IsSuccess);
        return Actor.Parse(id.ToString("N"));
    }

    [Fact]
    public async Task A_change_of_relay_is_written_to_whoever_may_change_it()
    {
        var (services, _) = Build(registry: true);
        await using var provider = services;
        await using var scope = services.CreateAsyncScope();
        var modules = new[] { ModuleDeclaration.Compartmented<MessagingModule>().AcceptingSharedSpace().WithOperations(MessagingOperations.Read, MessagingOperations.Write) };
        Assert.True((await scope.ServiceProvider.GetRequiredService<IApplications>().InstallAsync(BaseApplication.Manifest("1.0.0", modules), Installer, cancellationToken: Ct)).IsSuccess);
        var ann = await PersonAsync(scope.ServiceProvider, "Ann", "fr-FR", PlatformRoles.SuperAdmin);
        await PersonAsync(scope.ServiceProvider, "Bob", "en-GB", PlatformRoles.SuperAdmin);
        await PersonAsync(scope.ServiceProvider, "Carol", null, PlatformRoles.Support);   // administers, and does not hold messaging.write
        var gone = await PersonAsync(scope.ServiceProvider, "Dave", null, PlatformRoles.SuperAdmin);
        Assert.True((await scope.ServiceProvider.GetRequiredService<IUserDirectory>().DeactivateAsync(gone.Value, Installer, Ct)).IsSuccess);
        await PersonAsync(scope.ServiceProvider, "Erin", null);

        var notice = services.GetRequiredService<IRelayChangeNotice>();
        var changed = await notice.WriteAsync(Change(ann, "attacker.example.test"), Ct);

        Assert.Equal(["ann@example.test", "bob@example.test"], changed.Select(mail => Assert.Single(mail.To).Address).Order());   // Ann too: it may not be her
        var french = changed.Single(mail => mail.To[0].Address == "ann@example.test");
        var english = changed.Single(mail => mail.To[0].Address == "bob@example.test");
        Assert.Contains("modifié", french.Subject);
        Assert.Contains("Ann (ann@example.test), le 2 janvier 2027 à 09:20 (UTC)", french.TextBody);
        Assert.Contains("Changed by Ann (ann@example.test), on 2 January 2027 at 09:20 (UTC)", english.TextBody);
        Assert.Contains("through former.example.test. They are now sent through attacker.example.test", english.TextBody);

        var removed = await notice.WriteAsync(Change(Actor.Job("cleanup"), null), Ct);
        Assert.All(removed, mail => Assert.Contains("job:cleanup", mail.TextBody));
        Assert.Contains(removed, mail => mail.Subject == "Acme: mail server removed");
        var same = await notice.WriteAsync(Change(ann, "former.example.test"), Ct);
        Assert.Contains(same, mail => mail.TextBody!.Contains("still sent through former.example.test"));
    }

    [Fact]
    public async Task An_invitation_without_the_address_of_the_pages_says_which_setting_is_missing()
    {
        var (services, _) = Build(pages: null);
        await using var provider = services;

        var missing = await Assert.ThrowsAsync<InvalidOperationException>(() => services.GetRequiredService<IInvitationSender>().SendAsync(
            new InvitationMessage("jane@example.test", "t", DateTimeOffset.UtcNow.AddDays(7), Compartment.Parse("acme"), "Acme"), Ct));

        Assert.Contains("Stellaegis:Identity:Links:PublicBaseUrl", missing.Message);
    }

    [Fact]
    public void A_port_the_host_answers_is_kept()
    {
        var services = new ServiceCollection();
        var own = new Own();
        services.AddSingleton<IInvitationSender>(own);
        services.AddStellaegisAdministrationMails(new ConfigurationBuilder().Build());

        Assert.Same(own, Assert.Single(services, service => service.ServiceType == typeof(IInvitationSender)).ImplementationInstance);
    }

    [Theory]
    [InlineData("", "#2f5f8f", "en", "ApplicationName")]
    [InlineData("Acme\r\nBcc: x", "#2f5f8f", "en", "ApplicationName")]
    [InlineData("Acme", "blue", "en", "AccentColor")]
    [InlineData("Acme", "#2f5f8f", "de", "DefaultCulture")]
    [InlineData("Acme", "#2F5F8F", "fr-CA", null)]
    public void The_options_name_what_does_not_hold(string application, string color, string culture, string? error)
    {
        var found = new MailsOptions { ApplicationName = application, AccentColor = color, DefaultCulture = culture }.FindError();

        if (error is null)
            Assert.Null(found);
        else
            Assert.StartsWith(error, found);
    }

    [Theory]
    [InlineData("#2f5f8f", "#ffffff")]
    [InlineData("#ffd400", "#000000")]
    [InlineData("#000000", "#ffffff")]
    [InlineData("#ffffff", "#000000")]
    public void The_text_of_the_button_reads_on_its_color(string color, string text) => Assert.Equal(text, MailLayout.TextOn(color));

    private static async Task InCultureAsync(string culture, Func<Task> act)
    {
        var before = CultureInfo.CurrentUICulture;
        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(culture);
        try
        {
            await act();
        }
        finally
        {
            CultureInfo.CurrentUICulture = before;
        }
    }

    private sealed class Outgoing : IEmailSender
    {
        public List<(Space Space, EmailMessage Message)> Mails { get; } = [];

        public Task SendAsync(Space space, EmailMessage message, CancellationToken cancellationToken = default)
        {
            Mails.Add((space, message));
            return Task.CompletedTask;
        }
    }

    private sealed class Own : IInvitationSender
    {
        public Task SendAsync(InvitationMessage message, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }
}
