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
    [MaxLength(150)] public string FullName { get; set; } = "";
    [MaxLength(255)] public string Email { get; set; } = "";
    [MaxLength(255)] public string PasswordHash { get; set; } = "";
    [MaxLength(30)] public string AccountType { get; set; } = "Student";
    [MaxLength(50)] public string? StudentId { get; set; }
    [MaxLength(50)] public string? FacultyStaffId { get; set; }
    [MaxLength(150)] public string? ProgramDepartment { get; set; }
    [MaxLength(255)] public string? Address { get; set; }
    [MaxLength(30)] public string? ContactNumber { get; set; }
    [MaxLength(255)] public string? ProfilePhotoPath { get; set; }
    [MaxLength(500)] public string? NotificationPreferencesJson { get; set; }
    [MaxLength(30)] public string AccountStatus { get; set; } = AccountStates.PendingVerification;
    public DateTime? EmailVerifiedAtUtc { get; set; }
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
    public const string Approved = "Approved";
    public const string Rejected = "Rejected";
    public const string Revoked = "Revoked";
}

// Maps an organization maintained from the Admin workspace.
public sealed class OrganizationRecord
{
    public int OrganizationId { get; set; }
    public int? CollegeId { get; set; }
    [MaxLength(150)] public string OrganizationName { get; set; } = "";
    public int? AdviserUserId { get; set; }
    public User? Adviser { get; set; }
    public string OrganizationStatus { get; set; } = "Active";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class CollegeRecord
{
    public int CollegeId { get; set; }
    [MaxLength(150)] public string CollegeName { get; set; } = "";
}

public sealed class OrganizationAdviserAssignmentRecord
{
    public int OrganizationAdviserAssignmentId { get; set; }
    public int OrganizationId { get; set; }
    public OrganizationRecord Organization { get; set; } = null!;
    public int AdviserUserId { get; set; }
    public User Adviser { get; set; } = null!;
    public int? AssignedByUserId { get; set; }
    public User? AssignedBy { get; set; }
    public DateTime AssignedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class OrganizationMembershipRecord
{
    public int MembershipRequestId { get; set; } // Maps to MembershipId in the clean schema.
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
    public int BookingId { get; set; }
    public BookingRecord Booking { get; set; } = null!;
    public int FacilityId { get; set; }
    public FacilityRecord Facility { get; set; } = null!;
    public DateOnly ScheduleDate { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public string? Remarks { get; set; }
}

public sealed class BookingRecord
{
    public int BookingId { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public ICollection<BookingScheduleRecord> Schedules { get; set; } = new List<BookingScheduleRecord>();
    public int? ApprovedByUserId { get; set; }
    public int? OrganizationId { get; set; }
    public string BookingTitle { get; set; } = "";
    public string BookingFor { get; set; } = "";
    public string? OrganizationDepartment { get; set; }
    public string RequesterName { get; set; } = "";
    public string RequesterContactNumber { get; set; } = "";
    public string RequesterAddress { get; set; } = "";
    public string Purpose { get; set; } = "";
    public int NumberOfAttendees { get; set; }
    public string BookingStatus { get; set; } = "Submitted";
    public DateTime DateSubmitted { get; set; }
    public DateTime? DecisionDate { get; set; }
    public decimal TotalFeeAmount { get; set; }
    public decimal DepositRequiredAmount { get; set; }
    public string DisclosureVersion { get; set; } = "";
    public DateTime DisclosureAcceptedAt { get; set; }
    public DateTime? CorrectionDeadlineAt { get; set; }
    public DateTime? DepositDeadlineAt { get; set; }
    public DateTime? ConfirmedAt { get; set; }
    public DateTime? CancelledAt { get; set; }
    public string? CancellationReason { get; set; }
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
    public decimal DamageChargeAmount { get; set; }
    public string? Remarks { get; set; }
}

public sealed class FacilityOperatingHoursRecord
{
    public int OperatingHoursId { get; set; }
    public int FacilityId { get; set; }
    public FacilityRecord Facility { get; set; } = null!;
    public byte DayOfWeek { get; set; }
    public TimeOnly OpeningTime { get; set; }
    public TimeOnly ClosingTime { get; set; }
    public bool IsActive { get; set; }
    public DateOnly? EffectiveFrom { get; set; }
    public DateOnly? EffectiveTo { get; set; }
}

public sealed class MaintenanceBlockRecord
{
    public int MaintenanceId { get; set; }
    public int CategoryId { get; set; }
    public int? FacilityId { get; set; }
    public int? BookingId { get; set; }
    public int ReportedByUserId { get; set; }
    public int? AssignedToUserId { get; set; }
    public string MaintenanceTitle { get; set; } = "";
    public string Description { get; set; } = "";
    public string Priority { get; set; } = "Medium";
    public DateTime? ScheduledStartAt { get; set; }
    public DateTime? ScheduledEndAt { get; set; }
    public DateTime DateReported { get; set; }
    public DateTime? CompletionDate { get; set; }
    public bool IsCalendarBlock { get; set; }
    public string MaintenanceStatus { get; set; } = "";
    public string? PublicReason { get; set; }
    public string? PublicDescription { get; set; }
    public string? Remarks { get; set; }
}

public sealed class MaintenanceCategoryRecord
{
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = "";
    public string? CategoryDescription { get; set; }
    public string CategoryStatus { get; set; } = "Active";
}

public sealed class MaintenanceChecklistItemRecord
{
    public int MaintenanceChecklistItemId { get; set; }
    public int MaintenanceId { get; set; }
    public string ItemText { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsCompleted { get; set; }
    public int? CompletedByUserId { get; set; }
    public DateTime? CompletedAt { get; set; }
}

public sealed class PaymentRecord
{
    public int PaymentId { get; set; }
    public int BookingId { get; set; }
    public string PaymentType { get; set; } = "";
    public int? VerifiedByUserId { get; set; }
    public decimal AmountDue { get; set; }
    public decimal? AmountPaid { get; set; }
    public string? PaymentMethod { get; set; }
    public string? ReceiptNumber { get; set; }
    public string? ReceiptProofPath { get; set; }
    public string? ReceiptProofContentType { get; set; }
    public string PaymentStatus { get; set; } = "PendingVerification";
    public DateTime? SubmittedAt { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public string? Remarks { get; set; }
}

public sealed class FeedbackRecord
{
    public int FeedbackId { get; set; }
    public int UserId { get; set; }
    public int? BookingId { get; set; }
    public string FeedbackType { get; set; } = "";
    public int Rating { get; set; }
    public string Message { get; set; } = "";
    public DateTime DateSubmitted { get; set; }
    public string FeedbackStatus { get; set; } = "Visible";
    public string? AdminResponse { get; set; }
    public int? RespondedByUserId { get; set; }
    public DateTime? RespondedAt { get; set; }
}

public sealed class FeedbackPhotoRecord
{
    public int FeedbackPhotoId { get; set; }
    public int FeedbackId { get; set; }
    public string PhotoPath { get; set; } = "";
    public string? OriginalFileName { get; set; }
    public string? ContentType { get; set; }
    public DateTime DateUploaded { get; set; }
}

public sealed class FeedbackMessageRecord
{
    public int FeedbackMessageId { get; set; }
    public int FeedbackId { get; set; }
    public int? SenderUserId { get; set; }
    public string SenderRole { get; set; } = "Member";
    public string Message { get; set; } = "";
    public DateTime SentAt { get; set; }
}

public sealed class AnnouncementRecord
{
    public int AnnouncementId { get; set; }
    public int CreatedByUserId { get; set; }
    public string AnnouncementTitle { get; set; } = "";
    public string AnnouncementMessage { get; set; } = "";
    public string AnnouncementType { get; set; } = "";
    public string TargetAudience { get; set; } = "All";
    public DateTime DatePublished { get; set; }
    public DateTime? ExpirationDate { get; set; }
    public string AnnouncementStatus { get; set; } = "Published";
}

public sealed class DashboardHighlightRecord
{
    public int DashboardHighlightId { get; set; }
    public int CreatedByUserId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string AltText { get; set; } = "";
    public string TargetAudience { get; set; } = "All";
    public string ImagePath { get; set; } = "";
    public string ContentType { get; set; } = "image/jpeg";
    public string? SeedKey { get; set; }
    public int DisplayOrder { get; set; }
    public DateTime? StartsAtUtc { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class NotificationRecord
{
    public int NotificationId { get; set; }
    public int UserId { get; set; }
    public string NotificationTitle { get; set; } = "";
    public string NotificationMessage { get; set; } = "";
    public string NotificationType { get; set; } = "";
    public string? RelatedEntityType { get; set; }
    public int? RelatedEntityId { get; set; }
    public DateTime DateCreated { get; set; }
    public bool IsRead { get; set; }
    public DateTime? DateRead { get; set; }
    public bool IsArchived { get; set; }
    public DateTime? ArchivedAt { get; set; }
}

public sealed class AuditLogRecord
{
    public int LogId { get; set; }
    public int? UserId { get; set; }
    public string ActionType { get; set; } = "";
    public string EntityName { get; set; } = "";
    public int? RecordId { get; set; }
    public string ActionDescription { get; set; } = "";
    public string? OldValues { get; set; }
    public string? NewValues { get; set; }
    public string? IPAddress { get; set; }
    public DateTime ActionDate { get; set; }
}
