using System.Data.Common;
using Microsoft.Data.SqlClient;
using Npgsql;
using Stellaegis.Access.PostgreSQL;
using Stellaegis.Access.SqlServer;
using Stellaegis.Identity.PostgreSQL;
using Stellaegis.Identity.SqlServer;
using Stellaegis.Issuer.PostgreSQL;
using Stellaegis.Issuer.SqlServer;
using Stellaegis.Primitives.Data;
using Stellaegis.Registry.PostgreSQL;
using Stellaegis.Registry.SqlServer;
using Stellaegis.Secrets.PostgreSQL;
using Stellaegis.Secrets.SqlServer;

namespace Stellaegis.Administration.Sample;

/// <summary>
/// The engine that holds the five schemas of the base, chosen by <c>Sample:Engine</c>: everything the example does that
/// depends on it. A real host knows its engine and writes the registrations of that one.
/// </summary>
public abstract class Engine
{
    /// <summary>The role the installation grants the rights of the application to.</summary>
    public abstract string ApplicationRole { get; }

    /// <summary>The schemas of the modules.</summary>
    public abstract IReadOnlyList<ModuleDatabase> Databases { get; }

    /// <summary>
    /// Reads the engine, and hands its one connection string to the modules, each under its own section
    /// (<c>Stellaegis:Identity:PostgreSQL</c> and so on, <c>Stellaegis:Secrets</c> for the vault): the example holds them all in one database.
    /// </summary>
    /// <param name="configuration">The configuration of the host, which receives the connection strings.</param>
    /// <param name="administers">Whether the modules work under the installer's connection: the verb <c>validate</c>, whose
    /// authority is the access to that connection, not a session of the application.</param>
    public static Engine From(IConfigurationManager configuration, bool administers = false)
    {
        var name = configuration["Sample:Engine"];
        var application = Setting(configuration, $"Sample:{name}:ConnectionString");
        var installer = Setting(configuration, $"Sample:{name}:InstallerConnectionString");
        var connection = administers ? WithDatabaseOf(application, installer, name) : application;
        configuration.AddInMemoryCollection(new[] { "Identity", "Issuer", "Access", "Registry" }
            .Select(module => KeyValuePair.Create($"Stellaegis:{module}:{name}:ConnectionString", (string?)connection))
            .Append(KeyValuePair.Create("Stellaegis:Secrets:ConnectionString", (string?)connection)));
        return name switch
        {
            "PostgreSQL" => new PostgreSqlEngine(new(application), new(installer)),
            "SqlServer" => new SqlServerEngine(new(application), new(installer)),
            _ => throw new InvalidOperationException($"Sample:Engine is PostgreSQL or SqlServer, not '{name}'."),
        };
    }

    /// <summary>Registers the stores of the accounts, of the issuer, of the registry and of the vault, and the services over them.</summary>
    public abstract void AddBackbone(IServiceCollection services, IConfiguration configuration);

    /// <summary>Registers the stores of Access, and the decision over them.</summary>
    public abstract void AddAccess(IServiceCollection services, IConfiguration configuration);

    /// <summary>Creates the database, and the role where the life cycle does not, when they are missing.</summary>
    public abstract Task CreateDatabaseAsync();

    /// <summary>Opens the database of the application under the installer.</summary>
    public abstract Task<DbConnection> OpenAsInstallerAsync(CancellationToken cancellationToken);

    private static string WithDatabaseOf(string application, string installer, string? engine) => engine == "PostgreSQL"
        ? new NpgsqlConnectionStringBuilder(installer) { Database = new NpgsqlConnectionStringBuilder(application).Database }.ConnectionString
        : new SqlConnectionStringBuilder(installer) { InitialCatalog = new SqlConnectionStringBuilder(application).InitialCatalog }.ConnectionString;

    private static string Setting(IConfiguration configuration, string key)
        => configuration[key] is { Length: > 0 } value ? value : throw new InvalidOperationException($"{key} is not configured.");

    private protected static async Task<DbConnection> OpenAsync(DbConnection connection, CancellationToken cancellationToken = default)
    {
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    private protected static async Task<object?> RunAsync(DbConnection connection, string sql)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        return await command.ExecuteScalarAsync();
    }
}

/// <summary>PostgreSQL: the application under a role of its own, which owns nothing.</summary>
internal sealed class PostgreSqlEngine(NpgsqlConnectionStringBuilder application, NpgsqlConnectionStringBuilder installer) : Engine
{
    public override string ApplicationRole => application.Username!;

    public override IReadOnlyList<ModuleDatabase> Databases { get; } =
    [
        Stellaegis.Identity.PostgreSQL.IdentityDatabase.Value,
        Stellaegis.Issuer.PostgreSQL.IssuerDatabase.Value,
        Stellaegis.Access.PostgreSQL.AccessDatabase.Value,
        Stellaegis.Registry.PostgreSQL.RegistryDatabase.Value,
        Stellaegis.Secrets.PostgreSQL.SecretsDatabase.Value,
    ];

    public override void AddBackbone(IServiceCollection services, IConfiguration configuration) => services
        .AddStellaegisIdentityPostgreSQL(configuration)
        .AddStellaegisIssuerPostgreSQL(configuration)
        .AddStellaegisRegistryPostgreSQL(configuration)
        .AddDatabaseSecretsProvider(configuration);

    public override void AddAccess(IServiceCollection services, IConfiguration configuration) => services
        .AddStellaegisAccessPostgreSQL(configuration);

    public override async Task CreateDatabaseAsync()
    {
        await using var server = await OpenAsync(new NpgsqlConnection(installer.ConnectionString));
        if (await RunAsync(server, $"select 1 from pg_database where datname = '{application.Database}'") is null)
            await RunAsync(server, $"create database \"{application.Database}\"");
        if (await RunAsync(server, $"select 1 from pg_roles where rolname = '{ApplicationRole}'") is null)
            await RunAsync(server, $"create role \"{ApplicationRole}\" login password '{application.Password}'");
    }

    public override Task<DbConnection> OpenAsInstallerAsync(CancellationToken cancellationToken)
        => OpenAsync(new NpgsqlConnection(new NpgsqlConnectionStringBuilder(installer.ConnectionString) { Database = application.Database }.ConnectionString), cancellationToken);
}

/// <summary>
/// SQL Server, under integrated security: the example runs under the Windows account that installed it, which owns the
/// database. A deployment runs the application under an account of its own, made a member of the application role.
/// </summary>
internal sealed class SqlServerEngine(SqlConnectionStringBuilder application, SqlConnectionStringBuilder installer) : Engine
{
    public override string ApplicationRole => "stellaegis_app";

    public override IReadOnlyList<ModuleDatabase> Databases { get; } =
    [
        Stellaegis.Identity.SqlServer.IdentityDatabase.Value,
        Stellaegis.Issuer.SqlServer.IssuerDatabase.Value,
        Stellaegis.Access.SqlServer.AccessDatabase.Value,
        Stellaegis.Registry.SqlServer.RegistryDatabase.Value,
        Stellaegis.Secrets.SqlServer.SecretsDatabase.Value,
    ];

    public override void AddBackbone(IServiceCollection services, IConfiguration configuration) => services
        .AddStellaegisIdentitySqlServer(configuration)
        .AddStellaegisIssuerSqlServer(configuration)
        .AddStellaegisRegistrySqlServer(configuration)
        .AddSqlServerSecretsProvider(configuration);

    public override void AddAccess(IServiceCollection services, IConfiguration configuration) => services
        .AddStellaegisAccessSqlServer(configuration);

    public override async Task CreateDatabaseAsync()
    {
        await using var server = await OpenAsync(new SqlConnection(installer.ConnectionString));
        // The collation is written: without one, the database takes the instance's, which follows the machine.
        if (await RunAsync(server, $"select db_id(N'{application.InitialCatalog}')") is null or DBNull)
            await RunAsync(server, $"create database [{application.InitialCatalog}] collate French_100_CI_AS");
    }

    public override Task<DbConnection> OpenAsInstallerAsync(CancellationToken cancellationToken)
        => OpenAsync(new SqlConnection(new SqlConnectionStringBuilder(installer.ConnectionString) { InitialCatalog = application.InitialCatalog }.ConnectionString), cancellationToken);
}
