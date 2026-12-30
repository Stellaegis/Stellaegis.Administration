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
        Assert.False(host.GetProperty("handDelivery").GetBoolean());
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
    public async Task The_screens_are_told_that_an_invitation_may_be_handed_over()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration(), options => options.HandDelivery = true);

        Assert.True((await HostOfAsync(app, "/admin")).GetProperty("handDelivery").GetBoolean());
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
        Assert.Contains("frame-ancestors 'none'", PolicyOf(response));
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.True(response.Headers.CacheControl!.NoCache);
    }

    [Fact]
    public async Task The_policy_runs_the_scripts_of_the_package_alone_and_a_style_by_the_nonce_of_this_answer()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration());

        var policy = PolicyOf(await app.GetTestClient().GetAsync("/admin", Ct));
        var nonce = (await HostOfAsync(app, "/admin")).GetProperty("nonce").GetString();

        Assert.Contains("default-src 'none'; script-src 'self'; style-src 'nonce-", policy);
        Assert.Contains("connect-src 'self';", policy);
        Assert.DoesNotContain("unsafe", policy);
        Assert.DoesNotContain(nonce!, policy);   // another answer, another nonce
    }

    [Fact]
    public async Task An_issuer_and_routes_elsewhere_are_told_to_the_application_and_allowed_by_the_policy()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration(), options =>
        {
            options.Authority = "https://login.acme.test/issuer";
            options.ApiBase = "https://api.acme.test/admin";
        });

        var policy = PolicyOf(await app.GetTestClient().GetAsync("/admin", Ct));

        Assert.Equal("https://login.acme.test/issuer", (await HostOfAsync(app, "/admin")).GetProperty("authority").GetString());
        Assert.Contains("connect-src 'self' https://login.acme.test https://api.acme.test;", policy);
        Assert.Contains("frame-src 'self' https://login.acme.test;", policy);
    }

    [Fact]
    public async Task The_name_the_images_the_color_and_the_stylesheet_of_the_host_are_in_the_page_under_its_path_base()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration(), options =>
        {
            options.ApplicationName = "Acme & Sons";
            options.LogoPath = "/acme/logo.svg";
            options.FaviconPath = "https://cdn.acme.test/icon.png";
            options.AccentColor = "#A4262C";
            options.StylesheetPath = "/acme/admin.css";
        }, pathBase: "/app");

        var response = await app.GetTestClient().GetAsync("/app/admin", Ct);
        var page = await response.Content.ReadAsStringAsync(Ct);
        var host = await HostOfAsync(app, "/app/admin");

        Assert.Equal("Acme & Sons", host.GetProperty("applicationName").GetString());
        Assert.Equal("/app/acme/logo.svg", host.GetProperty("logoUrl").GetString());
        Assert.Equal("#A4262C", host.GetProperty("accentColor").GetString());
        Assert.Contains("<title>Acme &amp; Sons</title>", page);
        Assert.Contains("""<link rel="icon" href="https://cdn.acme.test/icon.png">""", page);
        Assert.Matches("""<body>\s*<link rel="stylesheet" nonce="[^"]+" href="/app/acme/admin.css">\s*<div id="root">""", page);
        Assert.Contains("img-src 'self' data: https://cdn.acme.test;", PolicyOf(response));
    }

    [Fact]
    public async Task A_host_that_says_nothing_of_its_looks_gets_a_name_and_a_color_and_no_file_is_asked()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration());

        var page = await app.GetTestClient().GetStringAsync("/admin", Ct);
        var host = await HostOfAsync(app, "/admin");

        Assert.Contains("<title>Administration</title>", page);
        Assert.DoesNotContain("<link", page);
        Assert.Equal(JsonValueKind.Null, host.GetProperty("logoUrl").ValueKind);
        Assert.Equal("#2f5f8f", host.GetProperty("accentColor").GetString());
    }

    [Theory]
    [InlineData("AccentColor", "blue")]
    [InlineData("AccentColor", "#12345g")]
    [InlineData("LogoPath", "logo.svg")]
    [InlineData("FaviconPath", "//cdn.acme.test/icon.png")]
    [InlineData("StylesheetPath", "javascript:alert(1)")]
    public async Task Looks_that_cannot_be_drawn_refuse_to_start(string option, string value)
    {
        var refused = await Assert.ThrowsAsync<OptionsValidationException>(
            () => StartAsync(app => app.MapStellaegisAdministration(), options => typeof(AdministrationOptions).GetProperty(option)!.SetValue(options, value)));

        Assert.Contains(option, refused.Message);
    }

    [Fact]
    public async Task The_renewal_comes_back_to_a_page_of_its_own_the_only_one_its_origin_may_frame()
    {
        await using var app = await StartAsync(app => app.MapStellaegisAdministration());

        var response = await app.GetTestClient().GetAsync("/admin/silent-callback?code=x", Ct);

        Assert.Contains("frame-ancestors 'self'", PolicyOf(response));
        Assert.Equal("SAMEORIGIN", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("silentCallback", ScriptIn(await response.Content.ReadAsStringAsync(Ct)));
    }

    [Theory]
    [InlineData("login.acme.test")]
    [InlineData("/issuer")]
    [InlineData("https://login.acme.test/")]
    public async Task An_issuer_without_a_whole_address_refuses_to_start(string authority)
    {
        var refused = await Assert.ThrowsAsync<OptionsValidationException>(
            () => StartAsync(app => app.MapStellaegisAdministration(), options => options.Authority = authority));

        Assert.Contains("Authority", refused.Message);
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

    private static string PolicyOf(HttpResponseMessage response) => response.Headers.GetValues("Content-Security-Policy").Single();

    private static string ScriptIn(string page) => ScriptElement().Match(page).Groups[1].Value;

    [GeneratedRegex("""id="stellaegis-host">(.*?)</script>""")]
    private static partial Regex HostElement();

    [GeneratedRegex("""type="module" src="(.*?)">""")]
    private static partial Regex ScriptElement();
}
