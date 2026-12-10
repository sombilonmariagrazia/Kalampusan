/* Fresh database only. Existing KalampusanDB tables must be baselined, not recreated. */
IF DB_NAME() <> N'KalampusanDB'
    THROW 52020, 'This EF initial migration script is only for KalampusanDB.', 1;

DECLARE @InitialMigrationApplied bit = 0;
IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NOT NULL
BEGIN
    EXEC sys.sp_executesql
        N'SELECT @Applied = CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = N''20261202025033_InitialCreate'') THEN 1 ELSE 0 END);',
        N'@Applied bit OUTPUT', @Applied = @InitialMigrationApplied OUTPUT;
END;

IF @InitialMigrationApplied = 0 AND EXISTS
(
    SELECT 1 FROM sys.tables AS existing
    WHERE existing.schema_id = SCHEMA_ID(N'dbo')
      AND existing.name IN
      (N'Announcement', N'AuditLog', N'Booking', N'BookingSchedule', N'BookingStatusHistory',
       N'College', N'Equipment', N'EquipmentRequest', N'EquipmentRequestDetail', N'Facility',
       N'FacilityOperatingHours', N'Feedback', N'Maintenance', N'MaintenanceCategory',
       N'Notification', N'Organization', N'OrganizationMembership', N'Payment', N'Role',
       N'User', N'UserSession', N'UserToken')
)
    THROW 52021, 'Application tables already exist. Stop: run BaselineExistingKalampusanDB.sql for this database instead.', 1;
IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [College] (
        [CollegeId] int NOT NULL IDENTITY,
        [CollegeName] nvarchar(150) NOT NULL,
        CONSTRAINT [PK_College] PRIMARY KEY ([CollegeId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Equipment] (
        [EquipmentId] int NOT NULL IDENTITY,
        [EquipmentName] nvarchar(150) NOT NULL,
        [Description] nvarchar(max) NULL,
        [AvailableQuantity] int NOT NULL,
        [Condition] nvarchar(100) NULL,
        [EquipmentStatus] nvarchar(20) NOT NULL,
        [DateAdded] datetime2 NOT NULL,
        CONSTRAINT [PK_Equipment] PRIMARY KEY ([EquipmentId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Facility] (
        [FacilityId] int NOT NULL IDENTITY,
        [FacilityName] nvarchar(150) NOT NULL,
        [CampusName] nvarchar(150) NOT NULL,
        [BuildingOrArea] nvarchar(150) NOT NULL,
        [LocationNotes] nvarchar(255) NULL,
        [Capacity] int NOT NULL,
        [Description] nvarchar(max) NULL,
        [FacilityStatus] nvarchar(20) NOT NULL DEFAULT N'Active',
        CONSTRAINT [PK_Facility] PRIMARY KEY ([FacilityId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Maintenance] (
        [MaintenanceId] int NOT NULL IDENTITY,
        [CategoryId] int NOT NULL,
        [FacilityId] int NULL,
        [BookingId] int NULL,
        [ReportedByUserId] int NOT NULL,
        [AssignedToUserId] int NULL,
        [MaintenanceTitle] nvarchar(200) NOT NULL,
        [Description] nvarchar(max) NOT NULL,
        [Priority] nvarchar(20) NOT NULL,
        [ScheduledStartAt] datetime2 NULL,
        [ScheduledEndAt] datetime2 NULL,
        [DateReported] datetime2 NOT NULL,
        [CompletionDate] datetime2 NULL,
        [IsCalendarBlock] bit NOT NULL,
        [MaintenanceStatus] nvarchar(30) NOT NULL,
        [PublicReason] nvarchar(200) NULL,
        [PublicDescription] nvarchar(1000) NULL,
        [Remarks] nvarchar(max) NULL,
        CONSTRAINT [PK_Maintenance] PRIMARY KEY ([MaintenanceId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [MaintenanceCategory] (
        [CategoryId] int NOT NULL IDENTITY,
        [CategoryName] nvarchar(max) NOT NULL,
        [CategoryDescription] nvarchar(max) NULL,
        [CategoryStatus] nvarchar(max) NOT NULL,
        CONSTRAINT [PK_MaintenanceCategory] PRIMARY KEY ([CategoryId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Role] (
        [RoleId] int NOT NULL IDENTITY,
        [RoleName] nvarchar(50) NOT NULL,
        CONSTRAINT [PK_Role] PRIMARY KEY ([RoleId])
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [FacilityOperatingHours] (
        [OperatingHoursId] int NOT NULL IDENTITY,
        [FacilityId] int NOT NULL,
        [DayOfWeek] tinyint NOT NULL,
        [OpeningTime] time(0) NOT NULL,
        [ClosingTime] time(0) NOT NULL,
        [IsActive] bit NOT NULL,
        [EffectiveFrom] date NULL,
        [EffectiveTo] date NULL,
        CONSTRAINT [PK_FacilityOperatingHours] PRIMARY KEY ([OperatingHoursId]),
        CONSTRAINT [FK_FacilityOperatingHours_Facility_FacilityId] FOREIGN KEY ([FacilityId]) REFERENCES [Facility] ([FacilityId]) ON DELETE CASCADE
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [User] (
        [UserId] int NOT NULL IDENTITY,
        [FullName] nvarchar(150) NOT NULL,
        [Email] nvarchar(255) NOT NULL,
        [PasswordHash] nvarchar(255) NOT NULL,
        [AccountType] nvarchar(30) NOT NULL,
        [StudentId] nvarchar(50) NULL,
        [FacultyStaffId] nvarchar(50) NULL,
        [ProgramDepartment] nvarchar(150) NULL,
        [Address] nvarchar(255) NULL,
        [ContactNumber] nvarchar(30) NULL,
        [ProfilePhotoPath] nvarchar(255) NULL,
        [NotificationPreferencesJson] nvarchar(500) NULL,
        [AccountStatus] nvarchar(30) NOT NULL,
        [EmailVerifiedAt] datetime2 NULL,
        [RoleId] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        [TermsAcceptedAt] datetime2 NULL,
        CONSTRAINT [PK_User] PRIMARY KEY ([UserId]),
        CONSTRAINT [FK_User_Role_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Role] ([RoleId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Announcement] (
        [AnnouncementId] int NOT NULL IDENTITY,
        [CreatedByUserId] int NOT NULL,
        [AnnouncementTitle] nvarchar(200) NOT NULL,
        [AnnouncementMessage] nvarchar(max) NOT NULL,
        [AnnouncementType] nvarchar(50) NOT NULL,
        [TargetAudience] nvarchar(30) NOT NULL,
        [DatePublished] datetime2 NOT NULL,
        [ExpirationDate] datetime2 NULL,
        [AnnouncementStatus] nvarchar(30) NOT NULL,
        CONSTRAINT [PK_Announcement] PRIMARY KEY ([AnnouncementId]),
        CONSTRAINT [FK_Announcement_User_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [AuditLog] (
        [LogId] int NOT NULL IDENTITY,
        [UserId] int NULL,
        [ActionType] nvarchar(100) NOT NULL,
        [EntityName] nvarchar(100) NOT NULL,
        [RecordId] int NULL,
        [ActionDescription] nvarchar(max) NOT NULL,
        [OldValues] nvarchar(max) NULL,
        [NewValues] nvarchar(max) NULL,
        [IPAddress] nvarchar(50) NULL,
        [ActionDate] datetime2(0) NOT NULL DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT [PK_AuditLog] PRIMARY KEY ([LogId]),
        CONSTRAINT [FK_AuditLog_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Notification] (
        [NotificationId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [NotificationTitle] nvarchar(200) NOT NULL,
        [NotificationMessage] nvarchar(max) NOT NULL,
        [NotificationType] nvarchar(50) NOT NULL,
        [RelatedEntityType] nvarchar(50) NULL,
        [RelatedEntityId] int NULL,
        [DateCreated] datetime2 NOT NULL,
        [IsRead] bit NOT NULL,
        [DateRead] datetime2 NULL,
        [IsArchived] bit NOT NULL,
        [ArchivedAt] datetime2 NULL,
        CONSTRAINT [PK_Notification] PRIMARY KEY ([NotificationId]),
        CONSTRAINT [FK_Notification_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Organization] (
        [OrganizationId] int NOT NULL IDENTITY,
        [CollegeId] int NOT NULL,
        [OrganizationName] nvarchar(150) NOT NULL,
        [AdviserUserId] int NULL,
        [OrganizationStatus] nvarchar(20) NOT NULL DEFAULT N'Active',
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Organization] PRIMARY KEY ([OrganizationId]),
        CONSTRAINT [FK_Organization_College_CollegeId] FOREIGN KEY ([CollegeId]) REFERENCES [College] ([CollegeId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Organization_User_AdviserUserId] FOREIGN KEY ([AdviserUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [UserSession] (
        [SessionId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [RefreshTokenHash] nvarchar(255) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [LastUsedAt] datetime2 NULL,
        [RevokedAt] datetime2 NULL,
        [UserAgent] nvarchar(500) NULL,
        CONSTRAINT [PK_UserSession] PRIMARY KEY ([SessionId]),
        CONSTRAINT [FK_UserSession_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE CASCADE
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [UserToken] (
        [UserTokenId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [TokenType] nvarchar(30) NOT NULL,
        [TokenHash] nvarchar(255) NOT NULL,
        [FailedAttempts] int NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UsedAt] datetime2 NULL,
        CONSTRAINT [PK_UserToken] PRIMARY KEY ([UserTokenId]),
        CONSTRAINT [FK_UserToken_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE CASCADE
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Booking] (
        [BookingId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [ApprovedByUserId] int NULL,
        [OrganizationId] int NULL,
        [BookingTitle] nvarchar(200) NOT NULL,
        [BookingFor] nvarchar(30) NOT NULL,
        [OrganizationDepartment] nvarchar(150) NULL,
        [RequesterName] nvarchar(150) NOT NULL,
        [RequesterContactNumber] nvarchar(30) NOT NULL,
        [RequesterAddress] nvarchar(255) NOT NULL,
        [Purpose] nvarchar(max) NOT NULL,
        [NumberOfAttendees] int NOT NULL,
        [BookingStatus] nvarchar(30) NOT NULL,
        [DateSubmitted] datetime2 NOT NULL,
        [DecisionDate] datetime2 NULL,
        [TotalFeeAmount] decimal(12,2) NOT NULL,
        [DepositRequiredAmount] decimal(12,2) NOT NULL,
        [DisclosureVersion] nvarchar(50) NOT NULL,
        [DisclosureAcceptedAt] datetime2 NOT NULL,
        [CorrectionDeadlineAt] datetime2 NULL,
        [DepositDeadlineAt] datetime2 NULL,
        [ConfirmedAt] datetime2 NULL,
        [CancelledAt] datetime2 NULL,
        [CancellationReason] nvarchar(1000) NULL,
        [RejectionReason] nvarchar(1000) NULL,
        CONSTRAINT [PK_Booking] PRIMARY KEY ([BookingId]),
        CONSTRAINT [FK_Booking_Organization_OrganizationId] FOREIGN KEY ([OrganizationId]) REFERENCES [Organization] ([OrganizationId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Booking_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [OrganizationMembership] (
        [MembershipId] int NOT NULL IDENTITY,
        [OrganizationId] int NOT NULL,
        [StudentUserId] int NOT NULL,
        [MembershipRole] nvarchar(30) NOT NULL,
        [MembershipStatus] nvarchar(20) NOT NULL,
        [RequestedAt] datetime2 NOT NULL,
        [ApprovedByUserId] int NULL,
        [ApprovedAt] datetime2 NULL,
        [AdviserNote] nvarchar(500) NULL,
        CONSTRAINT [PK_OrganizationMembership] PRIMARY KEY ([MembershipId]),
        CONSTRAINT [FK_OrganizationMembership_Organization_OrganizationId] FOREIGN KEY ([OrganizationId]) REFERENCES [Organization] ([OrganizationId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OrganizationMembership_User_ApprovedByUserId] FOREIGN KEY ([ApprovedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OrganizationMembership_User_StudentUserId] FOREIGN KEY ([StudentUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [BookingSchedule] (
        [ScheduleId] int NOT NULL IDENTITY,
        [BookingId] int NOT NULL,
        [FacilityId] int NOT NULL,
        [ScheduleDate] date NOT NULL,
        [StartTime] time NOT NULL,
        [EndTime] time NOT NULL,
        [Remarks] nvarchar(500) NULL,
        CONSTRAINT [PK_BookingSchedule] PRIMARY KEY ([ScheduleId]),
        CONSTRAINT [FK_BookingSchedule_Booking_BookingId] FOREIGN KEY ([BookingId]) REFERENCES [Booking] ([BookingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_BookingSchedule_Facility_FacilityId] FOREIGN KEY ([FacilityId]) REFERENCES [Facility] ([FacilityId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [BookingStatusHistory] (
        [StatusHistoryId] int NOT NULL IDENTITY,
        [BookingId] int NOT NULL,
        [ChangedByUserId] int NULL,
        [PreviousStatus] nvarchar(30) NULL,
        [NewStatus] nvarchar(30) NOT NULL,
        [Note] nvarchar(max) NULL,
        [ChangedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_BookingStatusHistory] PRIMARY KEY ([StatusHistoryId]),
        CONSTRAINT [FK_BookingStatusHistory_Booking_BookingId] FOREIGN KEY ([BookingId]) REFERENCES [Booking] ([BookingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_BookingStatusHistory_User_ChangedByUserId] FOREIGN KEY ([ChangedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [EquipmentRequest] (
        [RequestId] int NOT NULL IDENTITY,
        [BookingId] int NOT NULL,
        [ReviewedByUserId] int NULL,
        [RequestDate] datetime2 NOT NULL,
        [RequestStatus] nvarchar(30) NOT NULL,
        [ReviewedAt] datetime2 NULL,
        [Remarks] nvarchar(max) NULL,
        CONSTRAINT [PK_EquipmentRequest] PRIMARY KEY ([RequestId]),
        CONSTRAINT [FK_EquipmentRequest_Booking_BookingId] FOREIGN KEY ([BookingId]) REFERENCES [Booking] ([BookingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_EquipmentRequest_User_ReviewedByUserId] FOREIGN KEY ([ReviewedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Feedback] (
        [FeedbackId] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [BookingId] int NOT NULL,
        [FeedbackType] nvarchar(50) NOT NULL,
        [Rating] int NOT NULL,
        [Message] nvarchar(max) NOT NULL,
        [DateSubmitted] datetime2 NOT NULL,
        [FeedbackStatus] nvarchar(30) NOT NULL,
        [AdminResponse] nvarchar(max) NULL,
        [RespondedByUserId] int NULL,
        [RespondedAt] datetime2 NULL,
        CONSTRAINT [PK_Feedback] PRIMARY KEY ([FeedbackId]),
        CONSTRAINT [FK_Feedback_Booking_BookingId] FOREIGN KEY ([BookingId]) REFERENCES [Booking] ([BookingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Feedback_User_RespondedByUserId] FOREIGN KEY ([RespondedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Feedback_User_UserId] FOREIGN KEY ([UserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [Payment] (
        [PaymentId] int NOT NULL IDENTITY,
        [BookingId] int NOT NULL,
        [PaymentType] nvarchar(20) NOT NULL,
        [VerifiedByUserId] int NULL,
        [AmountDue] decimal(12,2) NOT NULL,
        [AmountPaid] decimal(12,2) NULL,
        [PaymentMethod] nvarchar(20) NULL,
        [ReceiptNumber] nvarchar(100) NULL,
        [ReceiptProofPath] nvarchar(500) NULL,
        [ReceiptProofContentType] nvarchar(100) NULL,
        [PaymentStatus] nvarchar(30) NOT NULL,
        [SubmittedAt] datetime2 NULL,
        [VerifiedAt] datetime2 NULL,
        [Remarks] nvarchar(max) NULL,
        CONSTRAINT [PK_Payment] PRIMARY KEY ([PaymentId]),
        CONSTRAINT [FK_Payment_Booking_BookingId] FOREIGN KEY ([BookingId]) REFERENCES [Booking] ([BookingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Payment_User_VerifiedByUserId] FOREIGN KEY ([VerifiedByUserId]) REFERENCES [User] ([UserId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE TABLE [EquipmentRequestDetail] (
        [RequestDetailId] int NOT NULL IDENTITY,
        [RequestId] int NOT NULL,
        [EquipmentId] int NOT NULL,
        [Quantity] int NOT NULL,
        [QuantityApproved] int NULL,
        [QuantityIssued] int NOT NULL,
        [QuantityReturned] int NOT NULL,
        [ReturnCondition] nvarchar(100) NULL,
        [DamageChargeAmount] decimal(12,2) NOT NULL CONSTRAINT [DF_EquipmentRequestDetail_DamageChargeAmount] DEFAULT (0),
        [Remarks] nvarchar(max) NULL,
        CONSTRAINT [PK_EquipmentRequestDetail] PRIMARY KEY ([RequestDetailId]),
        CONSTRAINT [CK_EquipmentRequestDetail_DamageChargeAmount] CHECK ([DamageChargeAmount] >= 0),
        CONSTRAINT [FK_EquipmentRequestDetail_EquipmentRequest_RequestId] FOREIGN KEY ([RequestId]) REFERENCES [EquipmentRequest] ([RequestId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_EquipmentRequestDetail_Equipment_EquipmentId] FOREIGN KEY ([EquipmentId]) REFERENCES [Equipment] ([EquipmentId]) ON DELETE NO ACTION
    );
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Announcement_CreatedByUserId] ON [Announcement] ([CreatedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLog_ActionDate] ON [AuditLog] ([ActionDate]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLog_EntityName_RecordId_ActionDate] ON [AuditLog] ([EntityName], [RecordId], [ActionDate]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLog_UserId] ON [AuditLog] ([UserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Booking_OrganizationId] ON [Booking] ([OrganizationId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Booking_UserId] ON [Booking] ([UserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_BookingSchedule_BookingId] ON [BookingSchedule] ([BookingId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_BookingSchedule_FacilityId] ON [BookingSchedule] ([FacilityId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_BookingStatusHistory_BookingId] ON [BookingStatusHistory] ([BookingId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_BookingStatusHistory_ChangedByUserId] ON [BookingStatusHistory] ([ChangedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_EquipmentRequest_BookingId] ON [EquipmentRequest] ([BookingId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_EquipmentRequest_ReviewedByUserId] ON [EquipmentRequest] ([ReviewedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_EquipmentRequestDetail_EquipmentId] ON [EquipmentRequestDetail] ([EquipmentId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_EquipmentRequestDetail_RequestId] ON [EquipmentRequestDetail] ([RequestId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_FacilityOperatingHours_FacilityId] ON [FacilityOperatingHours] ([FacilityId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Feedback_BookingId] ON [Feedback] ([BookingId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Feedback_RespondedByUserId] ON [Feedback] ([RespondedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Feedback_UserId_BookingId_FeedbackType] ON [Feedback] ([UserId], [BookingId], [FeedbackType]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notification_UserId_IsRead_IsArchived_DateCreated] ON [Notification] ([UserId], [IsRead], [IsArchived], [DateCreated]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Organization_AdviserUserId] ON [Organization] ([AdviserUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Organization_CollegeId_OrganizationName] ON [Organization] ([CollegeId], [OrganizationName]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrganizationMembership_ApprovedByUserId] ON [OrganizationMembership] ([ApprovedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrganizationMembership_OrganizationId_StudentUserId_MembershipStatus] ON [OrganizationMembership] ([OrganizationId], [StudentUserId], [MembershipStatus]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrganizationMembership_StudentUserId] ON [OrganizationMembership] ([StudentUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payment_BookingId] ON [Payment] ([BookingId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payment_VerifiedByUserId] ON [Payment] ([VerifiedByUserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Role_RoleName] ON [Role] ([RoleName]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_User_Email] ON [User] ([Email]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_User_RoleId] ON [User] ([RoleId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_UserSession_RefreshTokenHash] ON [UserSession] ([RefreshTokenHash]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserSession_UserId] ON [UserSession] ([UserId]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_UserToken_TokenHash] ON [UserToken] ([TokenHash]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserToken_UserId_TokenType_UsedAt] ON [UserToken] ([UserId], [TokenType], [UsedAt]);
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202025033_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202025033_InitialCreate', N'8.0.22');
END;
COMMIT;
BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202055711_AddOperatorAccountType'
)
BEGIN
    IF EXISTS (
        SELECT 1 FROM sys.check_constraints
        WHERE name = N'CK_User_AccountType'
          AND parent_object_id = OBJECT_ID(N'dbo.[User]')
    )
        ALTER TABLE dbo.[User] DROP CONSTRAINT CK_User_AccountType;
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202055711_AddOperatorAccountType'
)
BEGIN
    EXEC(N'ALTER TABLE [User] ADD CONSTRAINT [CK_User_AccountType] CHECK ([AccountType] IN (N''Student'', N''FacultyStaff'', N''Outsider'', N''Operator''))');
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202055711_AddOperatorAccountType'
)
BEGIN
    UPDATE account
    SET AccountType = N'Operator'
    FROM dbo.[User] AS account
    INNER JOIN dbo.Role AS role ON role.RoleId = account.RoleId
    WHERE role.RoleName = N'Operator'
      AND account.AccountType = N'FacultyStaff';
END;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202055711_AddOperatorAccountType'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202055711_AddOperatorAccountType', N'8.0.22');
END;

IF NOT EXISTS (SELECT 1 FROM [__EFMigrationsHistory] WHERE [MigrationId] = N'20261208130000_AddFeedbackConversation')
BEGIN
    CREATE TABLE dbo.FeedbackMessage
    (
        FeedbackMessageId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FeedbackMessage PRIMARY KEY,
        FeedbackId int NOT NULL,
        SenderUserId int NULL,
        SenderRole nvarchar(20) NOT NULL,
        Message nvarchar(4000) NOT NULL,
        SentAt datetime2 NOT NULL,
        CONSTRAINT FK_FeedbackMessage_Feedback FOREIGN KEY (FeedbackId) REFERENCES dbo.Feedback(FeedbackId) ON DELETE CASCADE,
        CONSTRAINT FK_FeedbackMessage_User FOREIGN KEY (SenderUserId) REFERENCES dbo.[User](UserId) ON DELETE SET NULL
    );
    CREATE INDEX IX_FeedbackMessage_FeedbackId_SentAt ON dbo.FeedbackMessage(FeedbackId, SentAt);
    CREATE INDEX IX_FeedbackMessage_SenderUserId ON dbo.FeedbackMessage(SenderUserId);
    INSERT INTO dbo.FeedbackMessage (FeedbackId, SenderUserId, SenderRole, Message, SentAt)
    SELECT f.FeedbackId, f.RespondedByUserId, N'Admin', CONVERT(nvarchar(4000), f.AdminResponse), COALESCE(f.RespondedAt, f.DateSubmitted)
    FROM dbo.Feedback AS f
    WHERE NULLIF(LTRIM(RTRIM(f.AdminResponse)), N'') IS NOT NULL;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Feedback_Status' AND parent_object_id = OBJECT_ID(N'dbo.Feedback'))
        ALTER TABLE dbo.Feedback DROP CONSTRAINT CK_Feedback_Status;
    UPDATE dbo.Feedback SET FeedbackStatus = N'AwaitingUser'
    WHERE FeedbackStatus = N'Reviewed' AND NULLIF(LTRIM(RTRIM(AdminResponse)), N'') IS NOT NULL;
    ALTER TABLE dbo.Feedback ADD CONSTRAINT CK_Feedback_Status
        CHECK (FeedbackStatus IN (N'Visible', N'Hidden', N'Reviewed', N'AwaitingAdmin', N'AwaitingUser', N'Completed'));
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261208130000_AddFeedbackConversation', N'8.0.22');
END;
IF NOT EXISTS (SELECT 1 FROM [__EFMigrationsHistory] WHERE [MigrationId] = N'20261208140000_AddDepositReceiptProof')
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261208140000_AddDepositReceiptProof', N'8.0.22');
END;
IF NOT EXISTS (SELECT 1 FROM [__EFMigrationsHistory] WHERE [MigrationId] = N'20261210100000_AddDepositPaymentMethod')
BEGIN
    IF COL_LENGTH(N'dbo.Payment', N'PaymentMethod') IS NULL
        ALTER TABLE dbo.Payment ADD PaymentMethod nvarchar(20) NULL;
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261210100000_AddDepositPaymentMethod', N'8.0.22');
END;
COMMIT;
