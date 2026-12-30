using System.Globalization;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Options;

namespace Stellaegis.Administration;

/// <summary>
/// The one page of the application: it loads the compiled script and says, in the page itself, what only the host
/// knows — where the application is mounted, where the routes and the issuer are. The application is compiled once for
/// every host, and carries no address of its own.
/// </summary>
/// <remarks>
/// The access token lives in the memory of this page: the content security policy runs the scripts of the package alone,
/// and lets them speak to the routes and the issuer alone.
/// </remarks>
internal sealed class AdministrationPage
{
    private const string AssetsPath = "/_content/Stellaegis.Administration/";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly IOptions<AdministrationOptions> _options;
    private readonly string _application;
    private readonly string _silentCallback;

    public AdministrationPage(IOptions<AdministrationOptions> options)
    {
        _options = options;
        using var manifest = typeof(AdministrationPage).Assembly.GetManifestResourceStream("ui.manifest.json")
            ?? throw new InvalidOperationException("Stellaegis.Administration was built without its application: ui.manifest.json is missing from the assembly.");
        using var entries = JsonDocument.Parse(manifest);
        _application = FileOf("src/main.tsx");
        _silentCallback = FileOf("src/silentCallback.ts");

        string FileOf(string entry) => entries.RootElement.GetProperty(entry).GetProperty("file").GetString()!;
    }

    /// <summary>The page of every screen.</summary>
    public Task WriteAsync(HttpContext http) => WriteAsync(http, _application, framedBy: "'none'");

    /// <summary>
    /// The page a renewal comes back to, in a frame the application opened: it hands the answer of the issuer to the
    /// application, and nothing else. The one page of the package that may be framed, by its own origin.
    /// </summary>
    public Task WriteSilentCallbackAsync(HttpContext http) => WriteAsync(http, _silentCallback, framedBy: "'self'");

    private Task WriteAsync(HttpContext http, string script, string framedBy)
    {
        var pathBase = http.Request.PathBase.Value ?? string.Empty;
        var settings = _options.Value;
        var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(16));
        // The default encoder of JSON escapes <, > and &: a path cannot close the element that carries it.
        var host = JsonSerializer.Serialize(new
        {
            BasePath = pathBase + MountPath(http),
            ApiBase = settings.ApiBase.StartsWith('/') ? pathBase + settings.ApiBase : settings.ApiBase,
            Authority = settings.Authority ?? pathBase,
            settings.ClientId,
            settings.Scope,
            Nonce = nonce,
        }, Json);

        // The sources beyond this host: the issuer and the routes, when they are elsewhere.
        var issuer = OriginOf(settings.Authority);
        var routes = OriginOf(settings.ApiBase);
        var headers = http.Response.Headers;
        // The page names the files of this version: kept by a browser, it would ask for those of the last one.
        headers.CacheControl = "no-cache";
        headers.Append("Content-Security-Policy",
            $"default-src 'none'; script-src 'self'; style-src 'nonce-{nonce}'; img-src 'self' data:; font-src 'self'; "
            + $"connect-src 'self'{issuer}{routes}; frame-src 'self'{issuer}; base-uri 'none'; form-action 'none'; frame-ancestors {framedBy}");
        headers.XFrameOptions = framedBy == "'none'" ? "DENY" : "SAMEORIGIN";
        headers.XContentTypeOptions = "nosniff";
        // The callback carries a code in its address.
        headers["Referrer-Policy"] = "no-referrer";
        http.Response.ContentType = "text/html; charset=utf-8";
        if (HttpMethods.IsHead(http.Request.Method))
            return Task.CompletedTask;
        return http.Response.WriteAsync(
            $$"""
            <!DOCTYPE html>
            <html lang="{{CultureInfo.CurrentUICulture.TwoLetterISOLanguageName}}">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Administration</title>
              <style nonce="{{nonce}}">body { margin: 0 }</style>
              <script type="application/json" id="stellaegis-host">{{host}}</script>
              <script type="module" src="{{HtmlEncoder.Default.Encode(pathBase + AssetsPath + script)}}"></script>
            </head>
            <body>
              <div id="root"></div>
            </body>
            </html>
            """, http.RequestAborted);
    }

    private static string OriginOf(string? address)
        => Uri.TryCreate(address, UriKind.Absolute, out var uri) && !uri.IsFile ? " " + uri.GetLeftPart(UriPartial.Authority) : string.Empty;

    /// <summary>
    /// The path of the request up to the screen, read from the route: a group of the host may have put segments before
    /// the prefix, a compartment among them, which only the request knows.
    /// </summary>
    private static string MountPath(HttpContext http)
    {
        var depth = ((RouteEndpoint)http.GetEndpoint()!).RoutePattern.PathSegments.Count - 1;
        var segments = http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries);
        return string.Concat(segments.Take(depth).Select(segment => "/" + segment));
    }
}
