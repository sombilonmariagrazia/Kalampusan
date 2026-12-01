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
    [MaxLength(100)] public string FullName { get; set; } = "";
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

public static class OrganizationMembershipStates
{
    public const string Pending = "Pending";
    public const string Active = "Active";
    public const string Rejected = "Rejected";
    public const string Revoked = "Revoked";
}

// Maps an organization maintained from the Admin workspace.
public sealed class OrganizationRecord
{
    public int OrganizationId { get; set; }
    [MaxLength(150)] public string OrganizationName { get; set; } = "";
    public int? AdviserUserId { get; set; }
    public User? Adviser { get; set; }
}

public sealed class OrganizationMembershipApproval
{
    public int MembershipRequestId { get; set; }
    public int OrganizationId { get; set; }
    public OrganizationRecord Organization { get; set; } = null!;
    public int StudentUserId { get; set; }
    public User Student { get; set; } = null!;
    [MaxLength(20)] public string RequestedRole { get; set; } = "";
    [MaxLength(20)] public string Status { get; set; } = OrganizationMembershipStates.Pending;
    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
    public int? ReviewedByUserId { get; set; }
    public User? ReviewedBy { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    [MaxLength(500)] public string? AdviserNote { get; set; }
}

public sealed class FacilityRecord
{
    public int FacilityId { get; set; }
    public string FacilityName { get; set; } = "";
    public string CampusName { get; set; } = "";
    public string BuildingOrArea { get; set; } = "";
    public string? LocationNotes { get; set; }
    public int Capacity { get; set; }
    public string? Description { get; set; }
    public string FacilityStatus { get; set; } = "Active";
}

public sealed class BookingScheduleRecord
{
    public int ScheduleId { get; set; }
    public int FacilityId { get; set; }
    public FacilityRecord Facility { get; set; } = null!;
    public DateOnly ScheduleDate { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public string AvailabilityStatus { get; set; } = "Available";
    public string? Remarks { get; set; }
}

public sealed class BookingRecord
{
    public int BookingId { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public int ScheduleId { get; set; }
    public BookingScheduleRecord Schedule { get; set; } = null!;
    public int? ApprovedByUserId { get; set; }
    public int? OrganizationId { get; set; }
    public string BookingTitle { get; set; } = "";
    public string BookingFor { get; set; } = "";
    public string? OrganizationDepartment { get; set; }
    public string Purpose { get; set; } = "";
    public int NumberOfAttendees { get; set; }
    public string BookingStatus { get; set; } = "Submitted";
    public DateTime DateSubmitted { get; set; }
    public DateTime? DecisionDate { get; set; }
    public string? RejectionReason { get; set; }
}

public sealed class BookingStatusHistoryRecord
{
    public int StatusHistoryId { get; set; }
    public int BookingId { get; set; }
    public int? ChangedByUserId { get; set; }
    public string? PreviousStatus { get; set; }
    public string NewStatus { get; set; } = "";
    public string? Note { get; set; }
    public DateTime ChangedAt { get; set; }
}

public sealed class EquipmentRecord
{
    public int EquipmentId { get; set; }
    public string EquipmentName { get; set; } = "";
    public string? Description { get; set; }
    public int TotalQuantity { get; set; }
    public string? Condition { get; set; }
    public string EquipmentStatus { get; set; } = "";
    public DateTime DateAdded { get; set; }
}

public sealed class EquipmentRequestRecord
{
    public int RequestId { get; set; }
    public int BookingId { get; set; }
    public int? ReviewedByUserId { get; set; }
    public DateTime RequestDate { get; set; }
    public string RequestStatus { get; set; } = "Pending";
    public DateTime? ReviewedAt { get; set; }
    public string? Remarks { get; set; }
}

public sealed class EquipmentRequestDetailRecord
{
    public int RequestDetailId { get; set; }
    public int RequestId { get; set; }
    public int EquipmentId { get; set; }
    public int QuantityRequested { get; set; }
    public int? QuantityApproved { get; set; }
    public int QuantityIssued { get; set; }
    public int QuantityReturned { get; set; }
    public string? ReturnCondition { get; set; }
    public string? Remarks { get; set; }
}
