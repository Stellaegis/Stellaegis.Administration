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
using Stellaegis.Primitives.AspNetCore;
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
            [Held("stellaegis", "users.read", secondFactor: true), Held("stellaegis", "roles.read")], Ct);

        var alone = await RightsOfAsync(app, "jane");
        var proven = await RightsOfAsync(app, "jane", "mfa");

        Assert.Equal(["roles.read"], alone.Allowed);
        Assert.Equal(["users.read"], alone.Awaiting);
        Assert.Equal(["roles.read", "users.read"], proven.Allowed);
        Assert.Empty(proven.Awaiting);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("invoicing")]
    public async Task What_a_person_holds_in_another_application_is_not_told_whatever_the_group_says(string? group)
    {
        await using var app = await StartAsync(application: group);
        await app.Services.GetRequiredService<IAccessProjection>().ReplaceAdminGrantsAsync("jane",
            [Held("invoicing", "users.read"), Held("stellaegis", "roles.read")], Ct);

        Assert.Equal(["roles.read"], (await RightsOfAsync(app, "jane")).Allowed);
    }

    [Fact]
    public async Task What_a_person_may_do_is_kept_by_no_cache()
    {
        await using var app = await StartAsync();

        var response = await SendAsync(app, "jane");

        Assert.True(response.Headers.CacheControl!.NoStore);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task The_screens_are_told_whether_there_are_several_compartments(bool many)
    {
        await using var app = await StartAsync(frame: many ? ApplicationFrame.ManyCompartments().WithSharedSpace() : null);

        var told = JsonDocument.Parse(await (await SendAsync(app, "jane")).Content.ReadAsStringAsync(Ct)).RootElement;

        Assert.Equal(many, told.GetProperty("manyCompartments").GetBoolean());
    }

    [Fact]
    public async Task A_host_without_the_other_modules_serves_the_route()
    {
        // Access may run apart, and so may the accounts, the issuer and the registry: the route needs the rights alone.
        await using var app = await StartAsync();

        Assert.Equal(["access"], app.Services.GetStellaegisModules().Select(module => module.Name));
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(app, "jane")).StatusCode);
    }

    [Fact]
    public async Task A_host_that_can_read_no_right_does_not_start_and_the_message_says_what_to_register()
    {
        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => StartAsync(access: false));

        Assert.Contains("Stellaegis.Access.Client", refused.Message);
    }

    private static async Task<WebApplication> StartAsync(bool access = true, ApplicationFrame? frame = null, string? application = null)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddStellaegisFrame(frame ?? ApplicationFrame.SingleCompartment(Compartment.Parse("acme")).WithSharedSpace());
        if (access)
            builder.Services.AddStellaegisAccessInMemory();
        builder.Services.AddStellaegisAdministration(_ => { });
        builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, HeaderScheme>("Test", _ => { });
        builder.Services.AddAuthorization();
        var app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        var group = app.MapGroup("/api/admin");
        if (application is not null)
            group.OfApplication(application);
        group.MapAdministrationEndpoints();
        await app.StartAsync(Ct);
        return app;
    }

    private static AccessGrant Held(string application, string operation, bool secondFactor = false) => new(Permission.Parse($"{application}:{operation}"), secondFactor);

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
}
