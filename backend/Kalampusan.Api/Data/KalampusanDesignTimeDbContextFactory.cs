using Microsoft.Extensions.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Kalampusan.Api.Services;

namespace Kalampusan.Api.Data;

/// <summary>
/// Creates the context for EF tooling without starting the API or running
/// startup provisioning against a developer's live database.
/// </summary>
public sealed class KalampusanDesignTimeDbContextFactory : IDesignTimeDbContextFactory<KalampusanDbContext>
{
    public KalampusanDbContext CreateDbContext(string[] args)
    {
        DevelopmentEnvLoader.Load();
        var configuration = new ConfigurationBuilder()
            .SetBasePath(AppContext.BaseDirectory)
            .AddJsonFile("appsettings.json", optional: true)
            .AddJsonFile("appsettings.Development.json", optional: true)
            .AddEnvironmentVariables()
            .Build();
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Set ConnectionStrings:DefaultConnection before using EF database commands.");

        var sqlConnection = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(connectionString);
        if (!string.Equals(sqlConnection.InitialCatalog, "KalampusanDB", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("EF database commands must target KalampusanDB. Update ConnectionStrings:DefaultConnection.");

        var options = new DbContextOptionsBuilder<KalampusanDbContext>()
            .UseSqlServer(connectionString)
            .Options;

        return new KalampusanDbContext(options);
    }
}
