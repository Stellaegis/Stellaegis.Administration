// The example host of Stellaegis.Administration: the base of the family — accounts, issuer, access, registry, mails — with the
// administration screens over it, on PostgreSQL or on SQL Server, in one process or in five (Topology.cs), for
// one compartment or for several, with the shared space the platform is administered from. samples/README.md says how to play it.
//
//   dotnet run -- install --admin-email admin@acme.test     the database, the schemas, the applications, the first administrator
//   dotnet run -- validate [<act-id> [--reject]]            what waits for a second administrator, when there is none yet
//   dotnet run                                              verifies the schemas, then serves

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Stellaegis.Access.AspNetCore;
using Stellaegis.Access.Client;
using Stellaegis.Administration;
using Stellaegis.Administration.Mails;
using Stellaegis.Administration.Sample;
using Stellaegis.Backplane;
using Stellaegis.Backplane.Client;
using Stellaegis.Backplane.Server;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Identity.Server;
using Stellaegis.Issuer;
using Stellaegis.Issuer.Client;
using Stellaegis.Issuer.Server;
using Stellaegis.Messaging;
using Stellaegis.Messaging.AspNetCore;
using Stellaegis.Messaging.MailKit;
using Stellaegis.Messaging.Outbox;
using Stellaegis.Messaging.Secrets;
using Stellaegis.Primitives;
using Stellaegis.Primitives.AspNetCore;
using Stellaegis.Primitives.Data;
using Stellaegis.Primitives.Hosting;
using Stellaegis.Registry;
using Stellaegis.Registry.AspNetCore;
using Stellaegis.Registry.Identity;

var builder = WebApplication.CreateBuilder(args);
var engine = Engine.From(builder.Configuration, administers: args is ["validate", ..]);
var parts = Topology.From(builder.Configuration);
var installs = args is ["install" or "validate", ..];   // a verb: one process, everything in it, no bus

// The accounts, the issuer and the registry write together — an account blocked is deactivated in the registry, its
// tokens revoked —: the authority and the routes hold the three, over the same schemas.
var backbone = installs || (parts & (Parts.Authority | Parts.Routes)) != 0;
var access = installs || parts.HasFlag(Parts.Access);
var hub = !installs && parts == Parts.Backplane;

var frame = SampleFrame.From(builder.Configuration);
builder.Services.AddStellaegisFrame(frame);
builder.Services.AddStellaegisAdministration(builder.Configuration);

// The bus comes before the modules, which publish nowhere when they find none.
if (hub || (!installs && (backbone || access)))
    builder.Services.AddStellaegisBackplane(Bus.Declare);
if (hub)
    builder.Services.AddStellaegisBackplaneServer<ServicesHearAll>(builder.Configuration).AddStellaegisInMemoryEventJournal();
if (!installs && (backbone || access))
{
    if (parts == Parts.All)
        builder.Services.AddStellaegisInMemoryBackplane();
    else
        builder.Services.AddStellaegisIssuerM2M(builder.Configuration).AddSingleton<IBackplaneTokenProvider, BusToken>().AddStellaegisBackplaneClient(builder.Configuration);
}

if (backbone)
{
    engine.AddBackbone(builder.Services, builder.Configuration);
    // The mails of the accounts and of the invitations, by the relay set from the screens and kept in the vault. Until one is
    // set, they go to the log. The outbox is in memory: a mail waiting for a second attempt does not outlive the process.
    if (installs)
        builder.Services.AddSingleton<IMessageOutbox, SentAtOnce>();
    builder.Services.AddStellaegisEmail(builder.Configuration);
    builder.Services.AddStellaegisMailKitTransport();
    builder.Services.AddStellaegisEmailVaultConfiguration(builder.Configuration);
    builder.Services.AddStellaegisMessagingConfigStore(builder.Configuration);
    builder.Services.AddStellaegisAdministrationMails(builder.Configuration);
}
if (access)
    engine.AddAccess(builder.Services, builder.Configuration);

// The rights the registry computes go to Access, and its decisions come from it: here, or over HTTP under a token.
if (backbone && access)
    builder.Services.AddStellaegisRightsSink<AccessRightsSink>();
else if (backbone)
{
    builder.Services.AddStellaegisIssuerM2M(builder.Configuration);
    builder.Services.AddStellaegisAccessClient(builder.Configuration).AddM2MToken("access");
    builder.Services.AddStellaegisHttpClient<HttpRightsSink, HttpRightsSink, AccessClientOptions>(builder.Configuration, AccessClientOptions.SectionName).AddM2MToken("access");
    builder.Services.RemoveAll<IRightsSink>();
    builder.Services.AddScoped<IRightsSink>(services => services.GetRequiredService<HttpRightsSink>());
}

if (installs)
{
    await using var installation = builder.Build();
    return args[0] == "validate"
        ? await Validate.RunAsync(installation.Services, args[1..])
        : await Install.RunAsync(engine, frame, installation.Services, args[1..]);
}

if (backbone || access || hub)
{
    builder.Services.AddStellaegisRequestContext(context =>
    {
        context.ActorFrom(Callers.PersonOrClient).ViaFromClaim("act");
        // No route of this host acts in a compartment: those of an application would name theirs, /api/{module}/t/{compartment}.
        if (frame.Compartments == CompartmentCount.Many)
            context.CompartmentFromRoute("compartment");
    });
    builder.Services.AddStellaegisBearer(builder.Configuration);
    if (hub)
        builder.Services.AddAuthorization();   // the bus asks who calls, and Access nothing
    else
        builder.Services.AddStellaegisAccessPolicies();
}

if (backbone)
{
    builder.Services.AddStellaegisLocalBlockedUsersSource();
    builder.Services.AddStellaegisIdentityAdmission(builder.Configuration);
    builder.Services.AddStellaegisIssuerAdmission(builder.Configuration);
    builder.Services.AddStellaegisRegistryIdentity();
    builder.Services.AddSingleton<IEventPublisher>(services => ActivatorUtilities.CreateInstance<SampleEventPublisher>(services, (IEventPublisher)services.GetRequiredService<IEventBus>()));
}

if (parts.HasFlag(Parts.Authority))
{
    // The authority joins the hub under a token it issues itself: it has to listen before it has joined.
    builder.Services.Configure<HostOptions>(options => options.ServicesStartConcurrently = true);
    builder.Services.AddStellaegisIdentityCookie();
    builder.Services.AddStellaegisIdentityPages(builder.Configuration);
    builder.Services.AddStellaegisIssuerPages(builder.Configuration);
    builder.Services.AddAuthentication(options =>
        {
            options.DefaultScheme = SampleSchemes.Name;
            options.DefaultAuthenticateScheme = SampleSchemes.Name;
            options.DefaultChallengeScheme = SampleSchemes.Name;
        })
        .AddPolicyScheme(SampleSchemes.Name, SampleSchemes.Name, scheme => scheme.ForwardDefaultSelector = SampleSchemes.Select);
}

if (parts.HasFlag(Parts.Routes))
{
    builder.Services.AddStellaegisIdentityAdministration();
    builder.Services.AddStellaegisIssuerAdministration();
    builder.Services.AddStellaegisRegistryAdministration();
}

builder.Services.AddRequestLocalization(options => options
    .SetDefaultCulture("fr")
    .AddSupportedCultures("fr", "en")
    .AddSupportedUICultures("fr", "en"));

// The screens call the issuer and the routes from their own origin, with a bearer token and never a cookie: these two
// accept the origins the configuration names, and no other.
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(cors => cors.AddDefaultPolicy(policy => policy
    .WithOrigins(origins)
    .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE")
    .WithHeaders("Authorization", "Content-Type")));

// Behind the proxy that serves the names, on this machine: the address and the scheme the browser asked are the ones it tells.
builder.Services.Configure<ForwardedHeadersOptions>(options => options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto);

var app = builder.Build();

if (backbone || access)
    await app.Services.VerifyStellaegisDatabasesAsync();

if (backbone)
    Bus.Connect(app.Services);

app.UseForwardedHeaders();
app.UseRequestLocalization();
app.MapStaticAssets();   // the files of the identity pages, and the compiled application of the administration
app.UseCors();
if (backbone || access || hub)
    app.UseAuthentication();
if (backbone)
    app.UseWhen(context => !context.Request.Path.StartsWithSegments("/connect"), door => door.UseStellaegisActorAdmission());
if (backbone || access || hub)
    app.UseAuthorization();

if (parts.HasFlag(Parts.Authority))
{
    app.MapStellaegisIdentityPages();
    app.MapStellaegisIssuer();
}

if (parts.HasFlag(Parts.Screens))
    app.MapStellaegisAdministration();   // /admin

if (parts.HasFlag(Parts.Routes))
{
    // The routes of the base: each asks for its operation in it, stellaegis:users.read.
    var administration = app.MapGroup("/api/admin").OfApplication(BaseApplication.Code).RequireAuthorizationPerPermission();
    administration.MapIdentityAdminEndpoints();
    administration.MapIssuerAdminEndpoints();
    administration.MapRegistryAdminEndpoints();
    administration.MapRegistryInvitationEndpoints();
    administration.MapMessagingAdminEndpoints();
    administration.MapAdministrationEndpoints();   // /api/admin/me
}

// Access and the bus answer over HTTP to the other processes, when there are others.
if (hub)
{
    app.MapBackplaneHub("/api/backplane/hub").RequireAuthorization();
    app.MapBackplaneEndpoints("/api/backplane").RequireAuthorization();
}

if (access && parts != Parts.All)
{
    app.MapGroup("/api").MapAccessDecisionEndpoints();   // who may ask depends on the application asked about: Access decides it
    app.MapGroup("/api").OfApplication(BaseApplication.Code).MapAccessProjectionEndpoints().RequireAuthorizationPerPermission();
}

app.Run();
return 0;
