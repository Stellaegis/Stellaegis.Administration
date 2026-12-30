using System.Net;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Stellaegis.Access;
using Stellaegis.Primitives;
using Stellaegis.Primitives.Hosting;

namespace Stellaegis.Administration.Tests;

/// <summary>The route that says what the caller may do, over Access in memory.</summary>
public sealed class RightsTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Without_a_sign_in_the_route_refuses()
    {
        await using var app = await StartAsync();

        var response = await app.GetTestClient().GetAsync("/api/admin/me", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task A_person_who_holds_nothing_gets_two_empty_lists_rather_than_a_refusal()
    {
        await using var app = await StartAsync();

        var rights = await RightsOfAsync(app, "john");

        Assert.Empty(rights.Allowed);
        Assert.Empty(rights.Awaiting);
    }

    [Fact]
    public async Task What_requires_a_second_factor_is_told_apart_until_the_session_proves_one()
    {
        await using var app = await StartAsync();
        await app.Services.GetRequiredService<IAccessProjection>().ReplaceAdminGrantsAsync("jane",
            [new AccessGrant("users.read", RequiresSecondFactor: true), new AccessGrant("roles.read", RequiresSecondFactor: false)], Ct);

        var alone = await RightsOfAsync(app, "jane");
        var proven = await RightsOfAsync(app, "jane", "mfa");

        Assert.Equal(["roles.read"], alone.Allowed);
        Assert.Equal(["users.read"], alone.Awaiting);
        Assert.Equal(["roles.read", "users.read"], proven.Allowed);
        Assert.Empty(proven.Awaiting);
    }

    [Fact]
    public async Task What_a_person_may_do_is_kept_by_no_cache()
    {
        await using var app = await StartAsync();

        var response = await SendAsync(app, "jane");

        Assert.True(response.Headers.CacheControl!.NoStore);
    }

    [Fact]
    public async Task A_host_without_the_whole_base_does_not_start_and_the_message_names_what_is_missing()
    {
        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => StartAsync(wholeBase: false));

        Assert.Contains("Stellaegis.Identity, Stellaegis.Issuer, Stellaegis.Registry", refused.Message);
        Assert.DoesNotContain("Stellaegis.Access,", refused.Message);
    }

    private static async Task<WebApplication> StartAsync(bool wholeBase = true)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddStellaegisFrame(ApplicationFrame.SingleCompartment(Compartment.Parse("acme")).WithSharedSpace());
        builder.Services.AddStellaegisAccessInMemory();
        builder.Services.AddStellaegisAdministration(_ => { });
        if (wholeBase)
        {
            builder.Services.AddStellaegisModule(ModuleDeclaration.WithoutCompartments<Identity>());
            builder.Services.AddStellaegisModule(ModuleDeclaration.WithoutCompartments<Issuer>());
            builder.Services.AddStellaegisModule(ModuleDeclaration.WithoutCompartments<Registry>());
        }
        builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, HeaderScheme>("Test", _ => { });
        builder.Services.AddAuthorization();
        var app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapGroup("/api/admin").MapAdministrationEndpoints();
        await app.StartAsync(Ct);
        return app;
    }

    private static async Task<HttpResponseMessage> SendAsync(WebApplication app, string subject, string? method = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/admin/me");
        request.Headers.Add("X-Subject", subject);
        if (method is not null)
            request.Headers.Add("X-Method", method);
        return await app.GetTestClient().SendAsync(request, Ct);
    }

    private static async Task<(string[] Allowed, string[] Awaiting)> RightsOfAsync(WebApplication app, string subject, string? method = null)
    {
        var response = await SendAsync(app, subject, method);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rights = JsonDocument.Parse(await response.Content.ReadAsStringAsync(Ct)).RootElement;
        return (Read("allowed"), Read("awaitingSecondFactor"));

        string[] Read(string list) => [.. rights.GetProperty(list).EnumerateArray().Select(operation => operation.GetString()!)];
    }

    /// <summary>A person named by a header, with how they proved who they are.</summary>
    private sealed class HeaderScheme(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (Request.Headers["X-Subject"].ToString() is not { Length: > 0 } subject)
                return Task.FromResult(AuthenticateResult.NoResult());
            var identity = new ClaimsIdentity([new Claim("sub", subject)], Scheme.Name);
            if (Request.Headers["X-Method"].ToString() is { Length: > 0 } method)
                identity.AddClaim(new Claim("amr", method));
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    private sealed class Identity : IStellaegisModule { public static string Name => "identity"; }

    private sealed class Issuer : IStellaegisModule { public static string Name => "issuer"; }

    private sealed class Registry : IStellaegisModule { public static string Name => "registry"; }
}
