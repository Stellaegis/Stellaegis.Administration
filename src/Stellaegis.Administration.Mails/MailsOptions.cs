using System.Globalization;
using Stellaegis.Primitives.Hosting;

namespace Stellaegis.Administration.Mails;

/// <summary>What the host says of the mails, under <c>Stellaegis:Administration:Mails</c>.</summary>
public sealed class MailsOptions : IValidatableOptions
{
    /// <summary>The configuration section the options are bound from.</summary>
    public const string SectionName = "Stellaegis:Administration:Mails";

    /// <summary>The name of the application: in the subject of every mail, and at its head. Required.</summary>
    public string ApplicationName { get; set; } = string.Empty;

    /// <summary>The color of the button, as <c>#rrggbb</c>; its text is white or black, whichever reads on it. <c>#2f5f8f</c> unless given.</summary>
    public string AccentColor { get; set; } = "#2f5f8f";

    /// <summary>
    /// The language of a mail when neither the account nor the request has one of those written, <c>fr</c> or <c>en</c>.
    /// <c>en</c> unless given.
    /// </summary>
    public string DefaultCulture { get; set; } = "en";

    /// <inheritdoc/>
    public string? FindError()
    {
        if (string.IsNullOrWhiteSpace(ApplicationName) || ApplicationName.Any(char.IsControl))
            return "ApplicationName is required, on one line: a person has to know which application writes to them.";
        if (AccentColor is not { Length: 7 } || AccentColor[0] != '#' || !int.TryParse(AccentColor.AsSpan(1), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out _))
            return "AccentColor is a color as #rrggbb, such as #2f5f8f.";
        return MailTexts.In(DefaultCulture) is null ? "DefaultCulture is fr or en, the languages the mails are written in." : null;
    }
}
