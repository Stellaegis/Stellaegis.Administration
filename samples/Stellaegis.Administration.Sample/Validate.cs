using Stellaegis.Primitives;
using Stellaegis.Registry;

namespace Stellaegis.Administration.Sample;

/// <summary>
/// The second channel of the acts that wait for a validation, a verb of the host: the way of an administrator alone, who has
/// nobody to validate on the screen. Who may run it is who reaches the installer's connection, on the server.
/// </summary>
/// <remarks>It runs beside the application, whose bus does not hear of it: a right it gives is seen once Access is read again.</remarks>
public static class Validate
{
    public static async Task<int> RunAsync(IServiceProvider provider, string[] args)
    {
        Guid actId = default;
        if (args.Length > 2 || (args.Length > 0 && !Guid.TryParse(args[0], out actId)) || (args.Length == 2 && args[1] != "--reject"))
        {
            Console.Error.WriteLine("usage: validate [<act-id> [--reject]]");
            return 2;
        }

        await using var scope = provider.CreateAsyncScope();
        var validations = scope.ServiceProvider.GetRequiredService<IValidations>();
        if (args.Length == 0)
        {
            var directory = scope.ServiceProvider.GetRequiredService<IUserDirectory>();
            var now = DateTimeOffset.UtcNow;
            var waiting = (await validations.ListAsync()).Where(act => act.IsPendingAt(now)).ToList();
            foreach (var act in waiting)
                Console.WriteLine($"{act.ActId}  {act.Kind} {await DescribeAsync(directory, act)}, asked by {await NameAsync(directory, act.Proposed.By.Value)} at {act.Proposed.At:u}, until {act.ExpiresAt:u}");
            if (waiting.Count == 0)
                Console.WriteLine("No act waits for a validation.");
            return 0;
        }

        // Who validates is the account of the system that ran the verb, recorded on the act.
        var actor = Actor.Parse($"system:{Environment.UserDomainName}\\{Environment.UserName}");
        var rejects = args.Length == 2;
        var closed = rejects
            ? await validations.RejectAsync(actId, actor, ValidationChannel.Console)
            : await validations.ValidateAsync(actId, actor, ValidationChannel.Console);
        if (closed.IsFailure)
        {
            Console.Error.WriteLine($"The act {actId} was not {(rejects ? "rejected" : "validated")}: {closed.Error}");
            return 1;
        }
        Console.WriteLine($"Act {actId} {(rejects ? "rejected" : "validated")} by {actor}.");
        return 0;
    }

    // What would take effect: nobody validates what they cannot read.
    private static async Task<string> DescribeAsync(IUserDirectory directory, PendingAct act) => act switch
    {
        { Definition: { } definition } => $"{act.Role} \"{definition.DisplayName}\", {act.Scope} {definition.Category}, holding {ListOf(definition.Permissions)}, assigning {AssignedBy(definition.Assignable ?? AssignableRoles.None)}",
        { Invitation: { } invitation } => $"{string.Join(", ", invitation.Roles)} for {invitation.Email}",
        _ => $"{act.Role} for {await NameAsync(directory, act.Subject)}",
    };

    private static string AssignedBy(AssignableRoles roles) => ListOf(
        [.. roles.AllPlatform ? ["every platform role"] : Array.Empty<string>(), .. roles.Compartment is CompartmentRoleSelector.None ? [] : new[] { $"compartment roles: {roles.Compartment}" }, .. roles.Roles]);

    private static string ListOf<T>(IReadOnlyCollection<T> items) => items.Count == 0 ? "nothing" : string.Join(", ", items);

    private static async Task<string> NameAsync(IUserDirectory directory, string? subject)
        => subject is not null && RegistryRules.IsSubject(subject) && (await directory.GetAsync(subject)) is { IsSuccess: true, Value: var person }
            ? $"{person.DisplayName} <{person.Email}>"
            : subject ?? "nobody";
}
