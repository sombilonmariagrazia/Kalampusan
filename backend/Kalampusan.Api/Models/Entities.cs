using System.ComponentModel.DataAnnotations;

namespace Kalampusan.Api.Models;

public static class AccountStates
{
    public const string PendingVerification = "PendingVerification";
    public const string Active = "Active";
    public const string Suspended = "Suspended";
}

public static class TokenKinds
{
    public const string EmailVerification = "EmailVerification";
    public const string PasswordReset = "PasswordReset";
}

public sealed class Role
{
    public int RoleId { get; set; }
    [MaxLength(50)] public string Name { get; set; } = "";
    public ICollection<User> Users { get; set; } = new List<User>();
}

public sealed class User
{
    public int UserId { get; set; }
    [MaxLength(100)] public string FirstName { get; set; } = "";
    [MaxLength(100)] public string LastName { get; set; } = "";
    [System.ComponentModel.DataAnnotations.Schema.NotMapped]
    public string FullName
    {
        get => string.Join(' ', new[] { FirstName, LastName }.Where(part => !string.IsNullOrWhiteSpace(part)));
        set
        {
            var nameParts = (value ?? "").Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
            FirstName = nameParts.FirstOrDefault() ?? "";
            LastName = string.Join(' ', nameParts.Skip(1));
        }
    }
    [MaxLength(255)] public string Email { get; set; } = "";
    [MaxLength(255)] public string PasswordHash { get; set; } = "";
    [MaxLength(30)] public string AccountType { get; set; } = "Student";
    [MaxLength(150)] public string? ProgramDepartment { get; set; }
    [MaxLength(255)] public string? Address { get; set; }
    [MaxLength(30)] public string? ContactNumber { get; set; }
    [MaxLength(30)] public string AccountStatus { get; set; } = AccountStates.PendingVerification;
    public int RoleId { get; set; }
    public Role Role { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? TermsAcceptedAtUtc { get; set; }
    public ICollection<UserToken> Tokens { get; set; } = new List<UserToken>();
    public ICollection<UserSession> Sessions { get; set; } = new List<UserSession>();
}

public sealed class UserToken
{
    public int UserTokenId { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    [MaxLength(32)] public string TokenType { get; set; } = "";
    [MaxLength(64)] public string TokenHash { get; set; } = "";
    public int FailedAttempts { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UsedAtUtc { get; set; }
}

public sealed class UserSession
{
    public int UserSessionId { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    [MaxLength(64)] public string RefreshTokenHash { get; set; } = "";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? LastUsedAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    [MaxLength(500)] public string? UserAgent { get; set; }
}
