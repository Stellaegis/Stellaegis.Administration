using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;

namespace Stellaegis.Administration.Mails;

/// <summary>
/// The two bodies of a mail, HTML and plain text. The styles are inline and the layout is one column: what every reader of
/// mail displays, a phone included. No image and no address but the link: nothing tells the sender the mail was opened.
/// </summary>
internal static class MailLayout
{
    public static (string Html, string Text) Write(Mail mail, MailTexts texts, MailsOptions options)
    {
        var html = new StringBuilder();
        var text = new StringBuilder();
        html.Append(CultureInfo.InvariantCulture, $"""
            <!DOCTYPE html>
            <html lang="{texts.Language}">
            <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{Encode(mail.Subject)}</title></head>
            <body style="margin:0;padding:24px 16px;font-family:'Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.5;color:#242424;background-color:#ffffff">
            <div style="max-width:560px;margin:0 auto">
            <p style="margin:0 0 24px;font-size:20px;font-weight:600">{Encode(options.ApplicationName)}</p>

            """);

        for (var i = 0; i < mail.Paragraphs.Count; i++)
        {
            Paragraph(mail.Paragraphs[i]);
            if (i > 0)
                continue;
            if (mail.Code is { } code)
            {
                html.Append(CultureInfo.InvariantCulture, $"""<p style="margin:0 0 16px;font-size:28px;font-weight:600;letter-spacing:4px">{Encode(code)}</p>{"\n"}""");
                text.Append(CultureInfo.InvariantCulture, $"    {code}\n\n");
            }
            if (mail.Link is { } link)
            {
                html.Append(CultureInfo.InvariantCulture, $"""<p style="margin:0 0 16px"><a href="{Encode(link.Address.AbsoluteUri)}" style="display:inline-block;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:600;color:{TextOn(options.AccentColor)};background-color:{options.AccentColor}">{Encode(link.Label)}</a></p>{"\n"}""");
                text.Append(link.Label).Append(texts.Colon).Append('\n').Append(link.Address.AbsoluteUri).Append("\n\n");
            }
        }

        if (mail.Link is { } copied)
            html.Append(CultureInfo.InvariantCulture, $"""<p style="margin:0 0 16px;font-size:14px;color:#616161">{Encode(texts.CopyLink)}<br><span style="word-break:break-all">{Encode(copied.Address.AbsoluteUri)}</span></p>{"\n"}""");
        var automatic = texts.Automatic(options.ApplicationName);
        html.Append(CultureInfo.InvariantCulture, $"""
            <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #d1d1d1;font-size:14px;color:#616161">{Encode(automatic)}</p>
            </div>
            </body>
            </html>
            """);
        text.Append(automatic).Append('\n');
        return (html.ToString(), text.ToString());

        void Paragraph(string words)
        {
            html.Append(CultureInfo.InvariantCulture, $"""<p style="margin:0 0 16px">{Encode(words)}</p>{"\n"}""");
            text.Append(words).Append("\n\n");
        }
    }

    private static string Encode(string value) => HtmlEncoder.Default.Encode(value);

    /// <summary>White or black, whichever contrasts more with the color (WCAG 2, relative luminance).</summary>
    internal static string TextOn(string color)
    {
        var value = int.Parse(color.AsSpan(1), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture);
        var luminance = 0.2126 * Linear(value >> 16) + 0.7152 * Linear((value >> 8) & 255) + 0.0722 * Linear(value & 255);
        return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#000000";

        static double Linear(int channel)
        {
            var c = channel / 255d;
            return c <= 0.04045 ? c / 12.92 : Math.Pow((c + 0.055) / 1.055, 2.4);
        }
    }
}
