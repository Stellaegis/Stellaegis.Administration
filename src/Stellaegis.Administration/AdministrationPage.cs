using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Options;

namespace Stellaegis.Administration;

/// <summary>
/// The one page of the application: it loads the compiled script and says, in the page itself, what only the host
/// knows — where the application is mounted, where the routes are. The application is compiled once for every host, and
/// carries no path of its own.
/// </summary>
internal sealed class AdministrationPage(IOptions<AdministrationOptions> options)
{
    private const string AssetsPath = "/_content/Stellaegis.Administration/";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly string _script = EntryScript();

    public Task WriteAsync(HttpContext http)
    {
        var pathBase = http.Request.PathBase.Value ?? string.Empty;
        var apiBase = options.Value.ApiBase;
        // The default encoder of JSON escapes <, > and &: a path cannot close the element that carries it.
        var host = JsonSerializer.Serialize(new
        {
            BasePath = pathBase + MountPath(http),
            ApiBase = apiBase.StartsWith('/') ? pathBase + apiBase : apiBase,
        }, Json);

        var headers = http.Response.Headers;
        // The page names the files of this version: kept by a browser, it would ask for those of the last one.
        headers.CacheControl = "no-cache";
        headers.Append("Content-Security-Policy", "frame-ancestors 'none'");
        headers.XFrameOptions = "DENY";
        headers.XContentTypeOptions = "nosniff";
        http.Response.ContentType = "text/html; charset=utf-8";
        if (HttpMethods.IsHead(http.Request.Method))
            return Task.CompletedTask;
        return http.Response.WriteAsync(
            $"""
            <!DOCTYPE html>
            <html lang="{CultureInfo.CurrentUICulture.TwoLetterISOLanguageName}">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Administration</title>
              <script type="application/json" id="stellaegis-host">{host}</script>
              <script type="module" src="{HtmlEncoder.Default.Encode(pathBase + AssetsPath + _script)}"></script>
            </head>
            <body style="margin: 0">
              <div id="root"></div>
            </body>
            </html>
            """, http.RequestAborted);
    }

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

    private static string EntryScript()
    {
        using var manifest = typeof(AdministrationPage).Assembly.GetManifestResourceStream("ui.manifest.json")
            ?? throw new InvalidOperationException("Stellaegis.Administration was built without its application: ui.manifest.json is missing from the assembly.");
        using var document = JsonDocument.Parse(manifest);
        return document.RootElement.GetProperty("src/main.tsx").GetProperty("file").GetString()!;
    }
}
