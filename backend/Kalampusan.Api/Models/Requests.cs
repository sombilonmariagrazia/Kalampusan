using System.ComponentModel.DataAnnotations;

namespace Kalampusan.Api.Models;

public sealed record RegisterRequest(
    [property: Required, StringLength(100, MinimumLength = 1)] string FullName,
    [property: Required, EmailAddress, StringLength(254)] string Email,
    [property: Required, StringLength(64, MinimumLength = 8), RegularExpression("^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,64}$", ErrorMessage = "Use 8–64 characters with an uppercase letter, a number, and a special character.")] string Password,
    [property: Required] string AccountType,
    [property: StringLength(50)] string? StudentId,
    [property: StringLength(50)] string? FacultyStaffId,
    [property: StringLength(120)] string? ProgramDepartment,
    [property: StringLength(200)] string? Address,
    [property: StringLength(20)] string? ContactNumber,
    [property: Range(typeof(bool), "true", "true")] bool AcceptedTerms);

public sealed record VerifyEmailRequest([property: Required, EmailAddress] string Email, [property: Required, RegularExpression("^[0-9]{6}$")] string Code);
public sealed record LoginRequest([property: Required, EmailAddress] string Email, [property: Required] string Password, bool RememberMe);
public sealed record EmailRequest([property: Required, EmailAddress] string Email);
public sealed record ResetPasswordRequest([property: Required, EmailAddress] string Email, [property: Required, RegularExpression("^[0-9]{6}$")] string Code, [property: Required, StringLength(64, MinimumLength = 8), RegularExpression("^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,64}$", ErrorMessage = "Use 8–64 characters with an uppercase letter, a number, and a special character.")] string Password);
public sealed record ChangePasswordRequest([property: Required] string CurrentPassword, [property: Required, StringLength(64, MinimumLength = 8)] string NewPassword);
public sealed record UpdateProfileRequest([property: Required, StringLength(100, MinimumLength = 1)] string FullName, [property: StringLength(200)] string? Address, [property: StringLength(20)] string? ContactNumber, [property: StringLength(120)] string? ProgramDepartment);
public sealed record UpdateNotificationPreferencesRequest(bool EmailUpdates, bool MaintenanceAlerts, bool EventReminders);
public sealed record UpdateProfilePhotoRequest([property: Required] string DataUrl);
public sealed record UserResponse(int UserId, string FullName, string Email, string AccountType, string? ProgramDepartment, string Role, string? Address, string? ContactNumber, DateTime CreatedAtUtc, DateTime UpdatedAtUtc);
public sealed record AccessTokenResponse(string AccessToken);
public sealed record AssistantChatMessage(string Role, string Content);
public sealed record AssistantChatRequest(IReadOnlyList<AssistantChatMessage>? Messages);
public sealed record AssistantBookingDraft(string Title, string Purpose, string Date, string StartTime, string EndTime, int Attendees);
public sealed record AssistantChatReply(string Reply, AssistantBookingDraft? BookingDraft);
public sealed record OrganizationMembershipApplicationRequest([property: Required] string RequestedRole);
public sealed record OrganizationMembershipByNameApplicationRequest([property: Required, StringLength(150)] string OrganizationName, [property: Required] string RequestedRole);
public sealed record OrganizationAdviserApplicationRequest([property: Required] int OrganizationId);
public sealed record OrganizationMembershipDecisionRequest([property: Required] string Decision, [property: StringLength(500)] string? Note);
public sealed record AssignOrganizationAdviserRequest([property: Required] int AdviserUserId);
public sealed record AssignOrganizationAdvisersRequest([property: Required, MaxLength(5)] IReadOnlyList<int> AdviserUserIds);
public sealed record CreateOrganizationRequest([property: Required, StringLength(150, MinimumLength = 2)] string OrganizationName, [property: Range(1, int.MaxValue)] int CollegeId);
public sealed record CreateCollegeRequest([property: Required, StringLength(150, MinimumLength = 2)] string CollegeName);
public sealed record CreateOperatorRequest(
    [property: Required, StringLength(100, MinimumLength = 1)] string FullName,
    [property: Required, EmailAddress, StringLength(254)] string Email,
    [property: Required, StringLength(150, MinimumLength = 2)] string ProgramDepartment);
