// The example host of Stellaegis.Administration: the base of the family — accounts, issuer, access, registry — composed
// in one process, on PostgreSQL or on SQL Server, with the administration screens over it. One compartment, the company,
// and the shared space the platform is administered from. samples/README.md says how to play it.
//
//   dotnet run -- install --admin-email admin@acme.test     the database, the schemas, the roles, the first administrator
//   dotnet run                                              verifies the schemas, then serves

using Microsoft.AspNetCore.Authentication;
using Stellaegis.Access.AspNetCore;
using Stellaegis.Administration;
using Stellaegis.Administration.Sample;
using Stellaegis.Identity;
using Stellaegis.Identity.AspNetCore;
using Stellaegis.Identity.Server;
using Stellaegis.Issuer;
using Stellaegis.Issuer.Client;
using Stellaegis.Issuer.Server;
using Stellaegis.Primitives;
using Stellaegis.Primitives.AspNetCore;
using Stellaegis.Primitives.Data;
using Stellaegis.Primitives.Hosting;
using Stellaegis.Registry;
using Stellaegis.Registry.AspNetCore;
using Stellaegis.Registry.Identity;

var builder = WebApplication.CreateBuilder(args);
var engine = Engine.From(builder.Configuration);

// What the installation and the application share: the frame, the four modules on the engine, and the rights the
// registry computes projected into Access.
builder.Services.AddStellaegisFrame(SampleFrame.Value);
engine.AddStores(builder.Services, builder.Configuration);
builder.Services.AddStellaegisRightsSink<AccessRightsSink>();
builder.Services.AddStellaegisAdministration(builder.Configuration);

if (args is ["install", ..])
{
    await using var installation = builder.Build();
    return await Install.RunAsync(engine, installation.Services, args[1..]);
}

builder.Services.AddStellaegisRequestContext(context => context.ActorFrom(Callers.PersonOrClient).ViaFromClaim("act"));

builder.Services.AddStellaegisIdentityCookie();
builder.Services.AddStellaegisIdentityPages(builder.Configuration);
builder.Services.AddStellaegisIdentityAdministration();
builder.Services.AddStellaegisLocalBlockedUsersSource();
builder.Services.AddStellaegisIdentityAdmission(builder.Configuration);

builder.Services.AddStellaegisIssuerAdministration();
builder.Services.AddStellaegisIssuerAdmission(builder.Configuration);
builder.Services.AddStellaegisIssuerPages(builder.Configuration);
builder.Services.AddStellaegisBearer(builder.Configuration);

builder.Services.AddStellaegisAccessPolicies();

builder.Services.AddStellaegisRegistryAdministration();
builder.Services.AddStellaegisRegistryIdentity();

builder.Services.AddAuthentication(options =>
    {
        options.DefaultScheme = SampleSchemes.Name;
        options.DefaultAuthenticateScheme = SampleSchemes.Name;
        options.DefaultChallengeScheme = SampleSchemes.Name;
    })
    .AddPolicyScheme(SampleSchemes.Name, SampleSchemes.Name, scheme => scheme.ForwardDefaultSelector = SampleSchemes.Select);

builder.Services.AddSingleton<IIdentityMailer, LoggingMailer>();
builder.Services.AddSingleton<IEventPublisher, SampleEventPublisher>();

builder.Services.AddRequestLocalization(options => options
    .SetDefaultCulture("fr")
    .AddSupportedCultures("fr", "en")
    .AddSupportedUICultures("fr", "en"));

var app = builder.Build();

await app.Services.VerifyStellaegisDatabasesAsync();

app.UseRequestLocalization();
app.MapStaticAssets();   // the files of the identity pages, and the compiled application of the administration
app.UseAuthentication();
app.UseWhen(context => !context.Request.Path.StartsWithSegments("/connect"), door => door.UseStellaegisActorAdmission());
app.UseAuthorization();

app.MapStellaegisIdentityPages();
app.MapStellaegisIssuer();

var administration = app.MapGroup("/api/admin");
administration.MapIdentityAdminEndpoints().RequireAuthorizationPerOperation(operation => operation.ToString());
administration.MapIssuerAdminEndpoints().RequireAuthorizationPerOperation(operation => operation.ToString());
administration.MapRegistryAdminEndpoints().RequireAuthorizationPerOperation(operation => operation.ToString());
administration.MapAdministrationEndpoints();   // /api/admin/me

app.MapStellaegisAdministration();   // /admin

app.Run();
return 0;
