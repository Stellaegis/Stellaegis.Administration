using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Stellaegis.Administration.Tests;

/// <summary>The page the host serves: where it answers, what it tells the application, what it refuses.</summary>
public sealed partial class PageTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/admin")]
    [InlineData("/admin/")]
    [InlineData("/admin/people/42")]
    [InlineData("/admin/people?search=jane%40acme.test")]
    public async Task Every_address_under_the_prefix_answers_the_page_mounted_at_the_prefix(string address)
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration());

        var host = await HostOfAsync(app, address);

        Assert.Equal("/admin", host.GetProperty("basePath").GetString());
        Assert.Equal("/api/admin", host.GetProperty("apiBase").GetString());
    }

    [Fact]
    public async Task Behind_a_path_base_the_application_the_routes_and_the_script_are_under_it()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration("/console"), pathBase: "/app");

        var host = await HostOfAsync(app, "/app/console/people");

        Assert.Equal("/app/console", host.GetProperty("basePath").GetString());
        Assert.Equal("/app/api/admin", host.GetProperty("apiBase").GetString());
        Assert.StartsWith("/app/_content/Stellaegis.Administration/", ScriptIn(await app.GetTestClient().GetStringAsync("/app/console", Ct)));
    }

    [Fact]
    public async Task Under_a_group_with_a_compartment_the_mount_is_the_one_of_the_request()
    {
        await using var app = await StartAsync(app => app.MapGroup("/t/{compartment}").MapStellaegisAdministration());

        var host = await HostOfAsync(app, "/t/acme/admin/members");

        Assert.Equal("/t/acme/admin", host.GetProperty("basePath").GetString());
    }

    [Fact]
    public async Task The_routes_may_be_on_another_host()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration(), options => options.ApiBase = "https://api.acme.test/admin");

        var host = await HostOfAsync(app, "/admin");

        Assert.Equal("https://api.acme.test/admin", host.GetProperty("apiBase").GetString());
    }

    [Fact]
    public async Task What_the_request_brings_into_the_page_cannot_leave_its_element()
    {
        await using var app = await StartAsync(app => app.MapGroup("/t/{compartment}").MapStellaegisAdministration());

        var page = await app.GetTestClient().GetStringAsync("/t/%3Cscript%3Ealert(1)%3C%2Fscript%3E/admin", Ct);

        Assert.DoesNotContain("<script>alert", page);
    }

    [Fact]
    public async Task A_missing_file_is_not_answered_by_the_page()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration());

        var response = await app.GetTestClient().GetAsync("/admin/main.js", Ct);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task The_page_is_open_under_a_host_that_closes_everything_refuses_frames_and_is_asked_again()
    {
        await using var app = await StartAsync(app =>
        {
            app.UseAuthorization();
            app.MapStellaegisAdministration();
        }, services: services => services.AddAuthorizationBuilder().SetFallbackPolicy(new(
            [new Microsoft.AspNetCore.Authorization.Infrastructure.DenyAnonymousAuthorizationRequirement()], [])));

        var response = await app.GetTestClient().GetAsync("/admin", Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("frame-ancestors 'none'", response.Headers.GetValues("Content-Security-Policy"));
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.True(response.Headers.CacheControl!.NoCache);
    }

    [Theory]
    [InlineData("")]
    [InlineData("api/admin")]
    [InlineData("/api/admin/")]
    [InlineData("//api.acme.test/admin")]
    [InlineData("ftp://api.acme.test/admin")]
    public async Task An_address_of_the_routes_that_cannot_work_refuses_to_start(string apiBase)
    {
        var refused = await Assert.ThrowsAsync<OptionsValidationException>(
            () => StartAsync(app => app.MapStellaegisAdministration(), options => options.ApiBase = apiBase));

        Assert.Contains("ApiBase", refused.Message);
    }

    [Fact]
    public void Mapped_without_being_registered_the_message_names_the_missing_call()
    {
        var app = WebApplication.CreateBuilder().Build();

        var refused = Assert.Throws<InvalidOperationException>(() => app.MapStellaegisAdministration());

        Assert.Contains("AddStellaegisAdministration", refused.Message);
    }

    private static async Task<WebApplication> StartAsync(
        Action<WebApplication> map, Action<AdministrationOptions>? options = null, string? pathBase = null, Action<IServiceCollection>? services = null)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddStellaegisAdministration(options ?? (_ => { }));
        services?.Invoke(builder.Services);
        var app = builder.Build();
        if (pathBase is not null)
        {
            app.UsePathBase(pathBase);
            app.UseRouting();
        }
        map(app);
        await app.StartAsync(Ct);
        return app;
    }

    private static async Task<JsonElement> HostOfAsync(WebApplication app, string address)
    {
        var page = await app.GetTestClient().GetStringAsync(address, Ct);
        return JsonDocument.Parse(HostElement().Match(page).Groups[1].Value).RootElement;
    }

    private static string ScriptIn(string page) => ScriptElement().Match(page).Groups[1].Value;

    [GeneratedRegex("""id="stellaegis-host">(.*?)</script>""")]
    private static partial Regex HostElement();

    [GeneratedRegex("""type="module" src="(.*?)">""")]
    private static partial Regex ScriptElement();
}
