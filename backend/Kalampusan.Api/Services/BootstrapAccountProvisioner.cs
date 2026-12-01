using System.Net.Mail;
using System.Text.RegularExpressions;
using System.Data;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Services;

public static partial class BootstrapAccountProvisioner
{
    private static readonly string[] AccountTypes = ["Student", "FacultyStaff", "Outsider"];
    private static readonly string[] PrivilegedRoles = ["Admin"];

    public static async Task ProvisionAsync(IServiceProvider services, IConfiguration configuration)
    {
        var configured = PrivilegedRoles
            .Select(role => ReadAccount(configuration.GetSection($"BootstrapAccounts:{role}"), role))
            .ToArray();

        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<KalampusanDbContext>();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var roles = await db.Roles.ToDictionaryAsync(role => role.Name);
        foreach (var roleName in new[] { "Member", "Admin", "Operator" })
        {
            if (roles.ContainsKey(roleName)) continue;
            var role = new Role { Name = roleName };
            db.Roles.Add(role);
            roles.Add(roleName, role);
        }
        await db.SaveChangesAsync();

        var firstAdmin = configured.Single();
        var anyAdminExists = await db.Users.AnyAsync(user => user.Role.Name == "Admin");
        var configuredAdminExists = await db.Users.AnyAsync(user => user.Email.ToUpper() == firstAdmin.Email.ToUpper() && user.Role.Name == "Admin");
        if (anyAdminExists && !configuredAdminExists)
            throw new InvalidOperationException("An Admin account already exists. First-Admin bootstrap is closed and did not add another Admin.");

        foreach (var account in configured)
        {
            var existing = await db.Users.Include(user => user.Role)
                .SingleOrDefaultAsync(user => user.Email.ToUpper() == account.Email.ToUpper());
            if (existing is not null)
            {
                if (existing.Role.Name != account.Role)
                    throw new InvalidOperationException($"Bootstrap email for {account.Role} is already assigned the {existing.Role.Name} role. Use a dedicated account or resolve the role assignment manually.");

                continue;
            }

            db.Users.Add(new User
            {
                FullName = account.FullName,
                Email = account.Email,
                PasswordHash = HashPassword(account.Password),
                AccountType = account.AccountType,
                ProgramDepartment = account.ProgramDepartment,
                AccountStatus = AccountStates.Active,
                RoleId = roles[account.Role].RoleId
            });
        }

        await db.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    private static BootstrapAccount ReadAccount(IConfigurationSection section, string role)
    {
        var email = section["Email"]?.Trim();
        var fullName = section["FullName"]?.Trim();
        var password = section["Password"];
        var accountType = NormalizeAccountType(section["AccountType"] ?? "");
        var department = section["ProgramDepartment"]?.Trim();

        if (string.IsNullOrWhiteSpace(email) || !MailAddress.TryCreate(email, out _))
            throw new InvalidOperationException($"BootstrapAccounts:{role}:Email must contain a valid email address.");
        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 100)
            throw new InvalidOperationException($"BootstrapAccounts:{role}:FullName is required and must be at most 100 characters.");
        if (password is null || !StrongPasswordRegex().IsMatch(password))
            throw new InvalidOperationException($"BootstrapAccounts:{role}:Password must be 8–64 characters with an uppercase letter, a number, and a special character.");
        if (accountType is null)
            throw new InvalidOperationException($"BootstrapAccounts:{role}:AccountType must be Student, FacultyStaff, or Outsider.");
        if (accountType != "Outsider" && string.IsNullOrWhiteSpace(department))
            throw new InvalidOperationException($"BootstrapAccounts:{role}:ProgramDepartment is required for Student and FacultyStaff accounts.");
        if (department?.Length > 150)
            throw new InvalidOperationException($"BootstrapAccounts:{role}:ProgramDepartment must be at most 150 characters.");

        return new BootstrapAccount(role, email, fullName, password, accountType, department);
    }

    private static string? NormalizeAccountType(string value) => value.Trim().ToLowerInvariant() switch
    {
        "student" => "Student",
        "faculty/staff" or "facultystaff" or "faculty staff" => "FacultyStaff",
        "outsider" => "Outsider",
        _ => null
    };

    private static string HashPassword(string password)
    {
        var prehash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(password)));
        return BCrypt.Net.BCrypt.HashPassword(prehash, workFactor: 12);
    }

    [GeneratedRegex("^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,64}$")]
    private static partial Regex StrongPasswordRegex();

    private sealed record BootstrapAccount(string Role, string Email, string FullName, string Password, string AccountType, string? ProgramDepartment);
}
