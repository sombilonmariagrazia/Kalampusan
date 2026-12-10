using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Data;

public sealed class KalampusanDbContext(DbContextOptions<KalampusanDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserToken> UserTokens => Set<UserToken>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<OrganizationRecord> Organizations => Set<OrganizationRecord>();
    public DbSet<CollegeRecord> Colleges => Set<CollegeRecord>();
    public DbSet<OrganizationMembershipRecord> OrganizationMemberships => Set<OrganizationMembershipRecord>();
    public DbSet<OrganizationAdviserAssignmentRecord> OrganizationAdviserAssignments => Set<OrganizationAdviserAssignmentRecord>();
    public DbSet<FacilityRecord> Facilities => Set<FacilityRecord>();
    public DbSet<FacilityOperatingHoursRecord> FacilityOperatingHours => Set<FacilityOperatingHoursRecord>();
    public DbSet<MaintenanceBlockRecord> MaintenanceBlocks => Set<MaintenanceBlockRecord>();
    public DbSet<MaintenanceCategoryRecord> MaintenanceCategories => Set<MaintenanceCategoryRecord>();
    public DbSet<MaintenanceChecklistItemRecord> MaintenanceChecklistItems => Set<MaintenanceChecklistItemRecord>();
    public DbSet<BookingScheduleRecord> BookingSchedules => Set<BookingScheduleRecord>();
    public DbSet<BookingRecord> Bookings => Set<BookingRecord>();
    public DbSet<BookingStatusHistoryRecord> BookingStatusHistory => Set<BookingStatusHistoryRecord>();
    public DbSet<EquipmentRecord> Equipment => Set<EquipmentRecord>();
    public DbSet<EquipmentRequestRecord> EquipmentRequests => Set<EquipmentRequestRecord>();
    public DbSet<EquipmentRequestDetailRecord> EquipmentRequestDetails => Set<EquipmentRequestDetailRecord>();
    public DbSet<PaymentRecord> Payments => Set<PaymentRecord>();
    public DbSet<FeedbackRecord> Feedback => Set<FeedbackRecord>();
    public DbSet<FeedbackPhotoRecord> FeedbackPhotos => Set<FeedbackPhotoRecord>();
    public DbSet<FeedbackMessageRecord> FeedbackMessages => Set<FeedbackMessageRecord>();
    public DbSet<AnnouncementRecord> Announcements => Set<AnnouncementRecord>();
    public DbSet<DashboardHighlightRecord> DashboardHighlights => Set<DashboardHighlightRecord>();
    public DbSet<NotificationRecord> Notifications => Set<NotificationRecord>();
    public DbSet<AuditLogRecord> AuditLogs => Set<AuditLogRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Role>(entity =>
        {
            entity.ToTable("Role");
            entity.Property(role => role.Name).HasColumnName("RoleName").HasMaxLength(50).IsRequired();
            entity.HasIndex(role => role.Name).IsUnique();
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("User", table => table.HasCheckConstraint(
                "CK_User_AccountType",
                "[AccountType] IN (N'Student', N'FacultyStaff', N'Outsider', N'Operator')"));
            entity.Property(user => user.FullName).HasColumnName("FullName").HasMaxLength(150).IsRequired();
            entity.Property(user => user.Email).HasMaxLength(255).IsRequired();
            entity.Property(user => user.PasswordHash).HasMaxLength(255).IsRequired();
            entity.Property(user => user.AccountType).HasMaxLength(30).IsRequired();
            entity.Property(user => user.ProgramDepartment).HasMaxLength(150);
            entity.Property(user => user.Address).HasMaxLength(255);
            entity.Property(user => user.ContactNumber).HasMaxLength(30);
            entity.Property(user => user.ProfilePhotoPath).HasMaxLength(255);
            entity.Property(user => user.NotificationPreferencesJson).HasMaxLength(500);
            entity.Property(user => user.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(user => user.UpdatedAtUtc).HasColumnName("UpdatedAt");
            entity.Property(user => user.TermsAcceptedAtUtc).HasColumnName("TermsAcceptedAt");
            entity.Property(user => user.EmailVerifiedAtUtc).HasColumnName("EmailVerifiedAt").HasColumnType("datetime2");
            entity.HasIndex(user => user.Email).IsUnique();
            entity.HasOne(user => user.Role).WithMany(role => role.Users).HasForeignKey(user => user.RoleId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<UserToken>(entity =>
        {
            entity.ToTable("UserToken");
            entity.HasKey(token => token.UserTokenId);
            entity.Property(token => token.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(token => token.ExpiresAtUtc).HasColumnName("ExpiresAt");
            entity.Property(token => token.UsedAtUtc).HasColumnName("UsedAt");
            entity.Property(token => token.TokenHash).HasMaxLength(255).IsRequired();
            entity.Property(token => token.TokenType).HasMaxLength(30).IsRequired();
            entity.HasIndex(token => token.TokenHash).IsUnique();
            entity.HasIndex(token => new { token.UserId, token.TokenType, token.UsedAtUtc });
            entity.HasOne(token => token.User).WithMany(user => user.Tokens).HasForeignKey(token => token.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserSession>(entity =>
        {
            entity.ToTable("UserSession");
            entity.HasKey(session => session.UserSessionId);
            entity.Property(session => session.UserSessionId).HasColumnName("SessionId");
            entity.Property(session => session.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(session => session.ExpiresAtUtc).HasColumnName("ExpiresAt");
            entity.Property(session => session.LastUsedAtUtc).HasColumnName("LastUsedAt");
            entity.Property(session => session.RevokedAtUtc).HasColumnName("RevokedAt");
            entity.Property(session => session.UserAgent).HasMaxLength(500);
            entity.Property(session => session.RefreshTokenHash).HasMaxLength(255).IsRequired();
            entity.HasIndex(session => session.RefreshTokenHash).IsUnique();
            entity.HasOne(session => session.User).WithMany(user => user.Sessions).HasForeignKey(session => session.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<OrganizationRecord>(entity =>
        {
            entity.ToTable("Organization");
            entity.HasKey(organization => organization.OrganizationId);
            entity.Property(organization => organization.OrganizationName).HasMaxLength(150).IsRequired();
            entity.Property(organization => organization.OrganizationStatus).HasMaxLength(20).HasDefaultValue("Active").IsRequired();
            entity.Property(organization => organization.CreatedAt).HasColumnType("datetime2");
            entity.HasIndex(organization => new { organization.CollegeId, organization.OrganizationName }).IsUnique();
            entity.HasOne<CollegeRecord>().WithMany().HasForeignKey(organization => organization.CollegeId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(organization => organization.Adviser).WithMany().HasForeignKey(organization => organization.AdviserUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CollegeRecord>(entity =>
        {
            entity.ToTable("College");
            entity.HasKey(college => college.CollegeId);
            entity.Property(college => college.CollegeName).HasMaxLength(150).IsRequired();
        });

        modelBuilder.Entity<OrganizationMembershipRecord>(entity =>
        {
            entity.ToTable("OrganizationMembership", table =>
            {
                table.HasCheckConstraint("CK_OrganizationMembership_Role", "[MembershipRole] IN (N'President', N'Vice President', N'Adviser')");
                table.HasCheckConstraint("CK_OrganizationMembership_Status", "[MembershipStatus] IN (N'Pending', N'Active', N'Approved', N'Rejected', N'Revoked')");
            });
            entity.HasKey(membership => membership.MembershipRequestId);
            entity.Property(membership => membership.MembershipRequestId).HasColumnName("MembershipId");
            entity.Property(membership => membership.RequestedRole).HasColumnName("MembershipRole").HasMaxLength(30).IsRequired();
            entity.Property(membership => membership.Status).HasColumnName("MembershipStatus").HasMaxLength(20).IsRequired();
            entity.Property(membership => membership.RequestedAtUtc).HasColumnName("RequestedAt");
            entity.Property(membership => membership.ReviewedByUserId).HasColumnName("ApprovedByUserId");
            entity.Property(membership => membership.ReviewedAtUtc).HasColumnName("ApprovedAt");
            entity.Property(membership => membership.AdviserNote).HasMaxLength(500);
            entity.Property(membership => membership.RequestedAtUtc).HasColumnType("datetime2");
            entity.Property(membership => membership.ReviewedAtUtc).HasColumnType("datetime2");
            entity.HasIndex(membership => new { membership.OrganizationId, membership.StudentUserId, membership.Status });
            entity.HasOne(membership => membership.Organization).WithMany().HasForeignKey(membership => membership.OrganizationId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(membership => membership.Student).WithMany().HasForeignKey(membership => membership.StudentUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(membership => membership.ReviewedBy).WithMany().HasForeignKey(membership => membership.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrganizationAdviserAssignmentRecord>(entity =>
        {
            entity.ToTable("OrganizationAdviserAssignment");
            entity.HasKey(assignment => assignment.OrganizationAdviserAssignmentId);
            entity.HasIndex(assignment => new { assignment.OrganizationId, assignment.AdviserUserId }).IsUnique();
            entity.Property(assignment => assignment.AssignedAtUtc).HasColumnType("datetime2");
            entity.HasOne(assignment => assignment.Organization).WithMany().HasForeignKey(assignment => assignment.OrganizationId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(assignment => assignment.Adviser).WithMany().HasForeignKey(assignment => assignment.AdviserUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(assignment => assignment.AssignedBy).WithMany().HasForeignKey(assignment => assignment.AssignedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FacilityRecord>(entity =>
        {
            entity.ToTable("Facility");
            entity.HasKey(facility => facility.FacilityId);
            entity.Property(facility => facility.FacilityName).HasMaxLength(150).IsRequired();
            entity.Property(facility => facility.CampusName).HasMaxLength(150).IsRequired();
            entity.Property(facility => facility.BuildingOrArea).HasMaxLength(150).IsRequired();
            entity.Property(facility => facility.LocationNotes).HasMaxLength(255);
            entity.Property(facility => facility.FacilityStatus).HasMaxLength(20).HasDefaultValue("Active").IsRequired();
        });

        modelBuilder.Entity<FacilityOperatingHoursRecord>(entity =>
        {
            entity.ToTable("FacilityOperatingHours");
            entity.HasKey(hours => hours.OperatingHoursId);
            entity.Property(hours => hours.OpeningTime).HasColumnType("time(0)");
            entity.Property(hours => hours.ClosingTime).HasColumnType("time(0)");
            entity.Property(hours => hours.EffectiveFrom).HasColumnType("date");
            entity.Property(hours => hours.EffectiveTo).HasColumnType("date");
        });

        modelBuilder.Entity<MaintenanceBlockRecord>(entity =>
        {
            entity.ToTable("Maintenance");
            entity.HasKey(block => block.MaintenanceId);
            entity.Property(block => block.MaintenanceTitle).HasMaxLength(200).IsRequired();
            entity.Property(block => block.Priority).HasMaxLength(20).IsRequired();
            entity.Property(block => block.MaintenanceStatus).HasMaxLength(30).IsRequired();
            entity.Property(block => block.DateReported).HasColumnType("datetime2");
            entity.Property(block => block.ScheduledStartAt).HasColumnType("datetime2");
            entity.Property(block => block.ScheduledEndAt).HasColumnType("datetime2");
            entity.Property(block => block.CompletionDate).HasColumnType("datetime2");
            entity.Property(block => block.PublicReason).HasMaxLength(200);
            entity.Property(block => block.PublicDescription).HasMaxLength(1000);
        });

        modelBuilder.Entity<MaintenanceCategoryRecord>(entity =>
        {
            entity.ToTable("MaintenanceCategory");
            entity.HasKey(category => category.CategoryId);
        });

        modelBuilder.Entity<MaintenanceChecklistItemRecord>(entity =>
        {
            entity.ToTable("MaintenanceChecklistItem");
            entity.HasKey(item => item.MaintenanceChecklistItemId);
            entity.Property(item => item.ItemText).HasMaxLength(500).IsRequired();
            entity.Property(item => item.CompletedAt).HasColumnType("datetime2");
            entity.HasIndex(item => new { item.MaintenanceId, item.SortOrder });
            entity.HasOne<MaintenanceBlockRecord>().WithMany().HasForeignKey(item => item.MaintenanceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<User>().WithMany().HasForeignKey(item => item.CompletedByUserId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<BookingScheduleRecord>(entity =>
        {
            entity.ToTable("BookingSchedule");
            entity.HasKey(schedule => schedule.ScheduleId);
            entity.Property(schedule => schedule.ScheduleDate).HasColumnType("date");
            entity.Property(schedule => schedule.StartTime).HasColumnType("time");
            entity.Property(schedule => schedule.EndTime).HasColumnType("time");
            entity.Property(schedule => schedule.Remarks).HasMaxLength(500);
            entity.HasOne(schedule => schedule.Facility).WithMany().HasForeignKey(schedule => schedule.FacilityId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(schedule => schedule.Booking).WithMany(booking => booking.Schedules).HasForeignKey(schedule => schedule.BookingId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<BookingRecord>(entity =>
        {
            entity.ToTable("Booking");
            entity.HasKey(booking => booking.BookingId);
            entity.Property(booking => booking.BookingTitle).HasMaxLength(200).IsRequired();
            entity.Property(booking => booking.BookingFor).HasMaxLength(30).IsRequired();
            entity.Property(booking => booking.OrganizationDepartment).HasMaxLength(150);
            entity.Property(booking => booking.RequesterName).HasMaxLength(150).IsRequired();
            entity.Property(booking => booking.RequesterContactNumber).HasMaxLength(30).IsRequired();
            entity.Property(booking => booking.RequesterAddress).HasMaxLength(255).IsRequired();
            entity.Property(booking => booking.BookingStatus).HasMaxLength(30).IsRequired();
            entity.Property(booking => booking.DisclosureVersion).HasMaxLength(50).IsRequired();
            entity.Property(booking => booking.TotalFeeAmount).HasPrecision(12, 2);
            entity.Property(booking => booking.DepositRequiredAmount).HasPrecision(12, 2);
            entity.Property(booking => booking.CancellationReason).HasMaxLength(1000);
            entity.Property(booking => booking.RejectionReason).HasMaxLength(1000);
            entity.Property(booking => booking.DateSubmitted).HasColumnType("datetime2");
            entity.Property(booking => booking.DecisionDate).HasColumnType("datetime2");
            entity.Property(booking => booking.DisclosureAcceptedAt).HasColumnType("datetime2");
            entity.Property(booking => booking.CorrectionDeadlineAt).HasColumnType("datetime2");
            entity.Property(booking => booking.DepositDeadlineAt).HasColumnType("datetime2");
            entity.Property(booking => booking.ConfirmedAt).HasColumnType("datetime2");
            entity.Property(booking => booking.CancelledAt).HasColumnType("datetime2");
            entity.HasOne(booking => booking.User).WithMany().HasForeignKey(booking => booking.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<OrganizationRecord>().WithMany().HasForeignKey(booking => booking.OrganizationId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<BookingStatusHistoryRecord>(entity =>
        {
            entity.ToTable("BookingStatusHistory");
            entity.HasKey(history => history.StatusHistoryId);
            entity.Property(history => history.PreviousStatus).HasMaxLength(30);
            entity.Property(history => history.NewStatus).HasMaxLength(30).IsRequired();
            entity.Property(history => history.ChangedAt).HasColumnType("datetime2");
            entity.HasOne<BookingRecord>().WithMany().HasForeignKey(history => history.BookingId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(history => history.ChangedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<EquipmentRecord>(entity =>
        {
            entity.ToTable("Equipment");
            entity.HasKey(item => item.EquipmentId);
            entity.Property(item => item.EquipmentName).HasMaxLength(150).IsRequired();
            entity.Property(item => item.TotalQuantity).HasColumnName("AvailableQuantity");
            entity.Property(item => item.Condition).HasMaxLength(100);
            entity.Property(item => item.EquipmentStatus).HasMaxLength(20).IsRequired();
            entity.Property(item => item.DateAdded).HasColumnType("datetime2");
        });

        modelBuilder.Entity<EquipmentRequestRecord>(entity =>
        {
            entity.ToTable("EquipmentRequest");
            entity.HasKey(request => request.RequestId);
            entity.Property(request => request.RequestStatus).HasMaxLength(30).IsRequired();
            entity.Property(request => request.RequestDate).HasColumnType("datetime2");
            entity.Property(request => request.ReviewedAt).HasColumnType("datetime2");
            entity.HasOne<BookingRecord>().WithMany().HasForeignKey(request => request.BookingId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(request => request.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<EquipmentRequestDetailRecord>(entity =>
        {
            entity.ToTable("EquipmentRequestDetail", table => table.HasCheckConstraint("CK_EquipmentRequestDetail_DamageChargeAmount", "[DamageChargeAmount] >= 0"));
            entity.HasKey(detail => detail.RequestDetailId);
            entity.Property(detail => detail.ReturnCondition).HasMaxLength(100);
            entity.Property(detail => detail.DamageChargeAmount).HasPrecision(12, 2).HasDefaultValue(0m);
            entity.HasOne<EquipmentRequestRecord>().WithMany().HasForeignKey(detail => detail.RequestId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<EquipmentRecord>().WithMany().HasForeignKey(detail => detail.EquipmentId).OnDelete(DeleteBehavior.Restrict);
            entity.Property(detail => detail.QuantityRequested).HasColumnName("Quantity");
        });

        modelBuilder.Entity<PaymentRecord>(entity =>
        {
            entity.ToTable("Payment");
            entity.HasKey(payment => payment.PaymentId);
            entity.Property(payment => payment.AmountDue).HasPrecision(12, 2);
            entity.Property(payment => payment.AmountPaid).HasPrecision(12, 2);
            entity.Property(payment => payment.PaymentType).HasMaxLength(20).IsRequired();
            entity.Property(payment => payment.PaymentMethod).HasMaxLength(20);
            entity.Property(payment => payment.ReceiptNumber).HasMaxLength(100);
            entity.Property(payment => payment.ReceiptProofPath).HasMaxLength(500);
            entity.Property(payment => payment.ReceiptProofContentType).HasMaxLength(100);
            entity.Property(payment => payment.PaymentStatus).HasMaxLength(30).IsRequired();
            entity.Property(payment => payment.SubmittedAt).HasColumnType("datetime2");
            entity.Property(payment => payment.VerifiedAt).HasColumnType("datetime2");
            entity.HasOne<BookingRecord>().WithMany().HasForeignKey(payment => payment.BookingId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(payment => payment.VerifiedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FeedbackRecord>(entity =>
        {
            entity.ToTable("Feedback");
            entity.HasKey(feedback => feedback.FeedbackId);
            entity.Property(feedback => feedback.FeedbackType).HasMaxLength(50).IsRequired();
            entity.Property(feedback => feedback.DateSubmitted).HasColumnType("datetime2");
            entity.Property(feedback => feedback.FeedbackStatus).HasMaxLength(30).IsRequired();
            entity.Property(feedback => feedback.RespondedAt).HasColumnType("datetime2");
            entity.HasIndex(feedback => new { feedback.UserId, feedback.BookingId, feedback.FeedbackType }).IsUnique().HasFilter("[BookingId] IS NOT NULL");
            entity.HasOne<User>().WithMany().HasForeignKey(feedback => feedback.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<BookingRecord>().WithMany().HasForeignKey(feedback => feedback.BookingId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(feedback => feedback.RespondedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FeedbackPhotoRecord>(entity =>
        {
            entity.ToTable("FeedbackPhoto");
            entity.HasKey(photo => photo.FeedbackPhotoId);
            entity.Property(photo => photo.PhotoPath).HasMaxLength(500).IsRequired();
            entity.Property(photo => photo.OriginalFileName).HasMaxLength(255);
            entity.Property(photo => photo.ContentType).HasMaxLength(100);
            entity.Property(photo => photo.DateUploaded).HasColumnType("datetime2");
            entity.HasIndex(photo => photo.FeedbackId);
            entity.HasOne<FeedbackRecord>().WithMany().HasForeignKey(photo => photo.FeedbackId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<FeedbackMessageRecord>(entity =>
        {
            entity.ToTable("FeedbackMessage");
            entity.HasKey(message => message.FeedbackMessageId);
            entity.Property(message => message.SenderRole).HasMaxLength(20).IsRequired();
            entity.Property(message => message.Message).HasMaxLength(4000).IsRequired();
            entity.Property(message => message.SentAt).HasColumnType("datetime2");
            entity.HasIndex(message => new { message.FeedbackId, message.SentAt });
            entity.HasOne<FeedbackRecord>().WithMany().HasForeignKey(message => message.FeedbackId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<User>().WithMany().HasForeignKey(message => message.SenderUserId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<AnnouncementRecord>(entity =>
        {
            entity.ToTable("Announcement");
            entity.HasKey(announcement => announcement.AnnouncementId);
            entity.Property(announcement => announcement.AnnouncementTitle).HasMaxLength(200).IsRequired();
            entity.Property(announcement => announcement.AnnouncementType).HasMaxLength(50).IsRequired();
            entity.Property(announcement => announcement.TargetAudience).HasMaxLength(30).IsRequired();
            entity.Property(announcement => announcement.DatePublished).HasColumnType("datetime2");
            entity.Property(announcement => announcement.ExpirationDate).HasColumnType("datetime2");
            entity.Property(announcement => announcement.AnnouncementStatus).HasMaxLength(30).IsRequired();
            entity.HasOne<User>().WithMany().HasForeignKey(announcement => announcement.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<DashboardHighlightRecord>(entity =>
        {
            entity.ToTable("DashboardHighlight", table => table.HasCheckConstraint(
                "CK_DashboardHighlight_TargetAudience", "[TargetAudience] IN (N'All', N'Student', N'FacultyStaff', N'Outsider')"));
            entity.HasKey(item => item.DashboardHighlightId);
            entity.Property(item => item.Title).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
            entity.Property(item => item.AltText).HasMaxLength(250).IsRequired();
            entity.Property(item => item.TargetAudience).HasMaxLength(30).IsRequired();
            entity.Property(item => item.ImagePath).HasMaxLength(500).IsRequired();
            entity.Property(item => item.ContentType).HasMaxLength(50).IsRequired();
            entity.Property(item => item.SeedKey).HasMaxLength(50);
            entity.Property(item => item.StartsAtUtc).HasColumnType("datetime2");
            entity.Property(item => item.ExpiresAtUtc).HasColumnType("datetime2");
            entity.Property(item => item.CreatedAtUtc).HasColumnType("datetime2").HasDefaultValueSql("SYSUTCDATETIME()");
            entity.Property(item => item.UpdatedAtUtc).HasColumnType("datetime2").HasDefaultValueSql("SYSUTCDATETIME()");
            entity.HasIndex(item => new { item.IsActive, item.TargetAudience, item.DisplayOrder });
            entity.HasIndex(item => item.SeedKey).IsUnique().HasFilter("[SeedKey] IS NOT NULL");
            entity.HasOne<User>().WithMany().HasForeignKey(item => item.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<NotificationRecord>(entity =>
        {
            entity.ToTable("Notification");
            entity.HasKey(notification => notification.NotificationId);
            entity.Property(notification => notification.NotificationTitle).HasMaxLength(200).IsRequired();
            entity.Property(notification => notification.NotificationType).HasMaxLength(50).IsRequired();
            entity.Property(notification => notification.RelatedEntityType).HasMaxLength(50);
            entity.Property(notification => notification.DateCreated).HasColumnType("datetime2");
            entity.Property(notification => notification.DateRead).HasColumnType("datetime2");
            entity.Property(notification => notification.ArchivedAt).HasColumnType("datetime2");
            entity.HasIndex(notification => new { notification.UserId, notification.IsRead, notification.IsArchived, notification.DateCreated });
            entity.HasOne<User>().WithMany().HasForeignKey(notification => notification.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<AuditLogRecord>(entity =>
        {
            entity.ToTable("AuditLog");
            entity.HasKey(log => log.LogId);
            entity.Property(log => log.ActionType).HasMaxLength(100).IsRequired();
            entity.Property(log => log.EntityName).HasMaxLength(100).IsRequired();
            entity.Property(log => log.IPAddress).HasMaxLength(50);
            entity.Property(log => log.ActionDate).HasColumnType("datetime2(0)").HasDefaultValueSql("SYSUTCDATETIME()").ValueGeneratedOnAdd();
            entity.HasIndex(log => log.ActionDate);
            entity.HasIndex(log => new { log.EntityName, log.RecordId, log.ActionDate });
            entity.HasOne<User>().WithMany().HasForeignKey(log => log.UserId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
