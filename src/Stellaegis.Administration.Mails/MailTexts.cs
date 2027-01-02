using System.Globalization;

namespace Stellaegis.Administration.Mails;

/// <summary>
/// What a mail says: its subject, its paragraphs, and between the first and the others the code to type or the link to
/// follow. Plain text everywhere: the layout encodes it.
/// </summary>
internal sealed record Mail(string Subject, IReadOnlyList<string> Paragraphs, string? Code = null, (string Label, Uri Address)? Link = null);

/// <summary>The words of the mails, in one language.</summary>
internal abstract class MailTexts
{
    private static readonly MailTexts French = new FrenchTexts();
    private static readonly MailTexts English = new EnglishTexts();

    /// <summary>The texts of a culture, <c>fr</c> or <c>fr-CA</c>, or <see langword="null"/> when none are written in it.</summary>
    public static MailTexts? In(string? culture) => culture?.Split('-', '_')[0].ToLowerInvariant() switch
    {
        "fr" => French,
        "en" => English,
        _ => null,
    };

    /// <summary>The language, as <c>lang</c> says it.</summary>
    public abstract string Language { get; }

    /// <summary>What introduces a link in the plain text, with the space French puts before it.</summary>
    public abstract string Colon { get; }

    /// <summary>Under a link: what to do when the button does not work.</summary>
    public abstract string CopyLink { get; }

    /// <summary>At the foot of every mail.</summary>
    public abstract string Automatic(string application);

    public abstract Mail VerificationCode(string application, string code, TimeSpan lifetime);

    public abstract Mail LoginCode(string application, string code, TimeSpan lifetime);

    public abstract Mail PasswordReset(string application, Uri link, TimeSpan lifetime);

    public abstract Mail Activation(string application, Uri link, TimeSpan lifetime);

    public abstract Mail AccountAlreadyExists(string application);

    public abstract Mail EmailChanged(string application, string newEmail, Uri revertLink, TimeSpan lifetime);

    public abstract Mail EmailChangeApproval(string application, string newEmail, Uri approvalLink, TimeSpan lifetime);

    public abstract Mail AccountLocked(string application, TimeSpan left);

    /// <param name="application">The name of the application.</param>
    /// <param name="place">The compartment the person is invited to, or <see langword="null"/> when the application has one only.</param>
    /// <param name="link">The link that accepts it.</param>
    /// <param name="lifetime">How long the link works.</param>
    public abstract Mail Invitation(string application, string? place, Uri link, TimeSpan lifetime);

    /// <summary>The invitation of an operator, who administers the platform and joins no compartment.</summary>
    /// <param name="application">The name of the application.</param>
    /// <param name="link">The link that accepts it.</param>
    /// <param name="lifetime">How long the link works.</param>
    public abstract Mail OperatorInvitation(string application, Uri link, TimeSpan lifetime);

    /// <summary>The mail server changed or removed, told to an administrator through the former one.</summary>
    /// <param name="application">The name of the application.</param>
    /// <param name="author">Who changed it: a name and an address, or the actor when it is no person.</param>
    /// <param name="at">When.</param>
    /// <param name="former">The server being left.</param>
    /// <param name="current">The server in place, or <see langword="null"/> when none is.</param>
    public abstract Mail RelayChanged(string application, string author, DateTimeOffset at, string former, string? current);

    /// <summary>A moment in universal time, which reads the same for administrators of several places.</summary>
    protected static string Moment(DateTimeOffset at, string culture, string format) => at.UtcDateTime.ToString(format, CultureInfo.GetCultureInfo(culture));

    /// <summary>A duration in the largest unit that says it whole, never shorter than it is: 90 minutes, 2 hours, 7 days.</summary>
    protected static string Duration(TimeSpan duration, (string One, string Many) minutes, (string One, string Many) hours, (string One, string Many) days)
    {
        var total = Math.Max(1, (long)Math.Ceiling(duration.TotalMinutes));
        var (count, unit) = total % 1440 == 0 ? (total / 1440, days) : total % 60 == 0 ? (total / 60, hours) : (total, minutes);
        return $"{count} {(count == 1 ? unit.One : unit.Many)}";
    }

    private sealed class FrenchTexts : MailTexts
    {
        public override string Language => "fr";

        public override string Colon => " :";

        public override string CopyLink => "Si le bouton ne fonctionne pas, copier cette adresse dans le navigateur :";

        public override string Automatic(string application) => $"Message automatique de {application}. Aucune réponse n’est attendue.";

        public override Mail VerificationCode(string application, string code, TimeSpan lifetime) => new(
            $"{application} : code de vérification",
            ["Pour confirmer cette adresse e-mail, saisir ce code sur la page ouverte :",
             $"Le code est valable {For(lifetime)}. Il ne doit être communiqué à personne.",
             "Si cette demande est inattendue, ignorer ce message."], Code: code);

        public override Mail LoginCode(string application, string code, TimeSpan lifetime) => new(
            $"{application} : code de connexion",
            ["Pour terminer la connexion, saisir ce code sur la page ouverte :",
             $"Le code est valable {For(lifetime)}. Il ne doit être communiqué à personne.",
             "Si cette connexion est inattendue, quelqu’un connaît le mot de passe du compte : le changer dès que possible."], Code: code);

        public override Mail PasswordReset(string application, Uri link, TimeSpan lifetime) => new(
            $"{application} : nouveau mot de passe",
            ["Un nouveau mot de passe a été demandé pour le compte lié à cette adresse.",
             $"Le lien est valable {For(lifetime)} et ne sert qu’une fois.",
             "Si cette demande est inattendue, ignorer ce message : le mot de passe actuel reste valable."], Link: ("Choisir un mot de passe", link));

        public override Mail Activation(string application, Uri link, TimeSpan lifetime) => new(
            $"{application} : activation du compte",
            [$"Un compte {application} a été créé pour cette adresse. Il reste à choisir son mot de passe.",
             $"Le lien est valable {For(lifetime)} et ne sert qu’une fois. Passé ce délai, un administrateur peut en envoyer un autre."], Link: ("Activer le compte", link));

        public override Mail AccountAlreadyExists(string application) => new(
            $"{application} : un compte existe déjà",
            ["Une inscription vient d’être demandée avec cette adresse, qui a déjà un compte.",
             "Pour y accéder, se connecter avec cette adresse. Si le mot de passe est oublié, la page de connexion permet d’en choisir un autre.",
             "Si cette demande est inattendue, ignorer ce message : rien n’a changé sur le compte."]);

        public override Mail EmailChanged(string application, string newEmail, Uri revertLink, TimeSpan lifetime) => new(
            $"{application} : adresse e-mail modifiée",
            [$"L’adresse du compte est maintenant {newEmail}. Si ce changement est voulu, il n’y a rien à faire.",
             $"Sinon, ce lien rétablit l’adresse précédente, supprime le mot de passe et ferme toutes les sessions. Il est valable {For(lifetime)}."], Link: ("Annuler le changement", revertLink));

        public override Mail EmailChangeApproval(string application, string newEmail, Uri approvalLink, TimeSpan lifetime) => new(
            $"{application} : changement d’adresse à approuver",
            [$"Il a été demandé que l’adresse du compte devienne {newEmail}. Le changement attend l’approbation de l’adresse actuelle.",
             $"Le lien est valable {For(lifetime)}. Sans approbation, l’adresse ne change pas.",
             "Si cette demande est inattendue, ne pas l’approuver et changer le mot de passe du compte."], Link: ("Approuver le changement", approvalLink));

        public override Mail AccountLocked(string application, TimeSpan left) => new(
            $"{application} : compte verrouillé",
            [$"Après plusieurs échecs de connexion, le compte est verrouillé. Il sera de nouveau accessible dans {For(left)}.",
             "Si ces essais sont inattendus, quelqu’un cherche peut-être le mot de passe. Il n’a pas été trouvé, et un mot de passe long et propre à ce compte reste la meilleure protection."]);

        public override Mail Invitation(string application, string? place, Uri link, TimeSpan lifetime) => new(
            $"{application} : invitation",
            [place is null ? $"Cette adresse est invitée à rejoindre {application}." : $"Cette adresse est invitée à rejoindre {place} dans {application}.",
             $"Le lien est valable {For(lifetime)}. Si cette adresse n’a pas encore de compte, il permet de le créer.",
             "Si cette invitation est inattendue, ignorer ce message."], Link: ("Accepter l’invitation", link));

        public override Mail OperatorInvitation(string application, Uri link, TimeSpan lifetime) => new(
            $"{application} : invitation à administrer",
            [$"Cette adresse est invitée à administrer {application}.",
             $"Le lien est valable {For(lifetime)}. Si cette adresse n’a pas encore de compte, il permet de le créer.",
             "Si cette invitation est inattendue, ignorer ce message."], Link: ("Accepter l’invitation", link));

        public override Mail RelayChanged(string application, string author, DateTimeOffset at, string former, string? current) => new(
            current is null ? $"{application} : serveur d’envoi des mails retiré" : $"{application} : serveur d’envoi des mails modifié",
            [$"Changement fait par {author}, le {Moment(at, "fr", "d MMMM yyyy 'à' HH:mm")} (UTC).",
             current is null ? $"Les mails partaient par {former}. Plus aucun ne part, jusqu’à un nouveau réglage."
                 : current == former ? $"Les mails partent toujours par {former}, avec d’autres réglages."
                 : $"Les mails partaient par {former}. Ils partent maintenant par {current}.",
             "Si ce changement est voulu, il n’y a rien à faire.",
             "Sinon, rétablir le serveur depuis l’administration et bloquer le compte qui l’a modifié. Les mails envoyés depuis ont pu être lus, liens de mot de passe compris."]);

        private static string For(TimeSpan duration) => Duration(duration, ("minute", "minutes"), ("heure", "heures"), ("jour", "jours"));
    }

    private sealed class EnglishTexts : MailTexts
    {
        public override string Language => "en";

        public override string Colon => ":";

        public override string CopyLink => "If the button does not work, copy this address into the browser:";

        public override string Automatic(string application) => $"Automatic message from {application}. No reply is expected.";

        public override Mail VerificationCode(string application, string code, TimeSpan lifetime) => new(
            $"{application}: verification code",
            ["To confirm this e-mail address, enter this code on the open page:",
             $"The code works for {For(lifetime)}. Do not share it with anyone.",
             "If you did not expect this request, ignore this message."], Code: code);

        public override Mail LoginCode(string application, string code, TimeSpan lifetime) => new(
            $"{application}: sign-in code",
            ["To finish signing in, enter this code on the open page:",
             $"The code works for {For(lifetime)}. Do not share it with anyone.",
             "If you are not signing in, someone knows the password of the account: change it as soon as possible."], Code: code);

        public override Mail PasswordReset(string application, Uri link, TimeSpan lifetime) => new(
            $"{application}: new password",
            ["A new password was requested for the account of this address.",
             $"The link works for {For(lifetime)}, once.",
             "If you did not expect this request, ignore this message: the current password still works."], Link: ("Choose a password", link));

        public override Mail Activation(string application, Uri link, TimeSpan lifetime) => new(
            $"{application}: account activation",
            [$"A {application} account was created for this address. Its password is yet to be chosen.",
             $"The link works for {For(lifetime)}, once. After that, an administrator can send another."], Link: ("Activate the account", link));

        public override Mail AccountAlreadyExists(string application) => new(
            $"{application}: an account already exists",
            ["Someone just tried to register with this address, which already has an account.",
             "To use it, sign in with this address. If the password is forgotten, the sign-in page lets you choose another.",
             "If you did not expect this request, ignore this message: nothing has changed on the account."]);

        public override Mail EmailChanged(string application, string newEmail, Uri revertLink, TimeSpan lifetime) => new(
            $"{application}: e-mail address changed",
            [$"The address of the account is now {newEmail}. If you made this change, there is nothing to do.",
             $"Otherwise, this link restores the previous address, removes the password and closes every session. It works for {For(lifetime)}."], Link: ("Undo the change", revertLink));

        public override Mail EmailChangeApproval(string application, string newEmail, Uri approvalLink, TimeSpan lifetime) => new(
            $"{application}: change of address to approve",
            [$"A request was made to change the address of the account to {newEmail}. It waits for the approval of the current address.",
             $"The link works for {For(lifetime)}. Without approval, the address does not change.",
             "If you did not expect this request, do not approve it, and change the password of the account."], Link: ("Approve the change", approvalLink));

        public override Mail AccountLocked(string application, TimeSpan left) => new(
            $"{application}: account locked",
            [$"After several failed sign-ins, the account is locked. It can be used again in {For(left)}.",
             "If those attempts are not yours, someone may be trying to guess the password. They did not find it, and a long password used nowhere else remains the best protection."]);

        public override Mail Invitation(string application, string? place, Uri link, TimeSpan lifetime) => new(
            $"{application}: invitation",
            [place is null ? $"This address is invited to join {application}." : $"This address is invited to join {place} in {application}.",
             $"The link works for {For(lifetime)}. If this address has no account yet, it lets you create one.",
             "If you did not expect this invitation, ignore this message."], Link: ("Accept the invitation", link));

        public override Mail OperatorInvitation(string application, Uri link, TimeSpan lifetime) => new(
            $"{application}: invitation to administer",
            [$"This address is invited to administer {application}.",
             $"The link works for {For(lifetime)}. If this address has no account yet, it lets you create one.",
             "If you did not expect this invitation, ignore this message."], Link: ("Accept the invitation", link));

        public override Mail RelayChanged(string application, string author, DateTimeOffset at, string former, string? current) => new(
            current is null ? $"{application}: mail server removed" : $"{application}: mail server changed",
            [$"Changed by {author}, on {Moment(at, "en-GB", "d MMMM yyyy 'at' HH:mm")} (UTC).",
             current is null ? $"E-mails were sent through {former}. None is sent any more, until a server is set up again."
                 : current == former ? $"E-mails are still sent through {former}, with other settings."
                 : $"E-mails were sent through {former}. They are now sent through {current}.",
             "If this change is expected, there is nothing to do.",
             "Otherwise, set the server back from the administration, and block the account that changed it. The e-mails sent since may have been read, password links included."]);

        private static string For(TimeSpan duration) => Duration(duration, ("minute", "minutes"), ("hour", "hours"), ("day", "days"));
    }
}
