using System.ComponentModel.DataAnnotations;

namespace Kalampusan.Api.Models;

public sealed record RegisterRequest(
    [property: Required, StringLength(100, MinimumLength = 2)] string FullName,
    [property: Required, EmailAddress, StringLength(254)] string Email,
    [property: Required, StringLength(64, MinimumLength = 8)] string Password,
    [property: Required] string AccountType,
    [property: StringLength(120)] string? ProgramDepartment,
    [property: StringLength(200)] string? Address,
    [property: StringLength(20)] string? ContactNumber,
    [property: Range(typeof(bool), "true", "true")] bool AcceptedTerms);

public sealed record VerifyEmailRequest([property: Required, EmailAddress] string Email, [property: Required, RegularExpression("^[0-9]{6}$")] string Code);
public sealed record LoginRequest([property: Required, EmailAddress] string Email, [property: Required] string Password, bool RememberMe);
public sealed record EmailRequest([property: Required, EmailAddress] string Email);
public sealed record ResetPasswordRequest([property: Required, EmailAddress] string Email, [property: Required, RegularExpression("^[0-9]{6}$")] string Code, [property: Required, StringLength(64, MinimumLength = 8)] string Password);
public sealed record UserResponse(int UserId, string FullName, string Email, string AccountType, string? ProgramDepartment, string Role);
public sealed record AuthResponse(string AccessToken, DateTime ExpiresAtUtc, UserResponse User);
