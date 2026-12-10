/*
    KALAMPUSAN GYM BOOKING DATABASE - CLEAN DBMS BASELINE

    Source: the submitted 22-table DBMS model (the schema in all tables.sql).
    This script creates a NEW database named KalampusanDB.
    It does not drop, alter, or copy data from any existing database.

    Deliberate model changes for the agreed booking flow:
      1. Booking is the parent event. BookingSchedule stores one or more daily
         facility time ranges for that event. ScheduleId is no longer stored on
         Booking, so multi-day requests remain one booking.
      2. Availability is calculated from FacilityOperatingHours minus active
         BookingSchedule ranges and active Maintenance calendar blocks. Do not
         pre-create rows with AvailabilityStatus='Available'.
      3. Maintenance can represent an operator work item or a public facility
         block, avoiding a separate block table.
      4. Payment allows multiple rows per booking for deposit, balance, and
         refund transactions.
      5. OrganizationMembership is the single membership/request table.

    Fee calculation belongs in the API and must be stored as a snapshot on
    Booking: academic/organization use is free; personal/outside use is
    charged at the agreed rate, with paid hours rounded up per day and the
    outside minimum applied per day. The API must validate 48-hour notice,
    operating hours, overlaps and all requested dates in one serializable
    transaction before inserting the booking and its daily ranges.

    Run the whole file in SSMS. Review the target database name before running.
*/

USE [master];
GO

IF DB_ID(N'KalampusanDB') IS NULL
BEGIN
    EXEC(N'CREATE DATABASE [KalampusanDB];');
END;
GO

USE [KalampusanDB];
GO

IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped = 0)
    THROW 52000, 'KalampusanDB already contains user objects. This baseline will not overwrite them.', 1;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    CREATE TABLE dbo.Role
    (
        RoleId       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Role PRIMARY KEY,
        RoleName     nvarchar(50) NOT NULL,
        Description  nvarchar(255) NULL,
        CONSTRAINT UQ_Role_RoleName UNIQUE (RoleName)
    );

    CREATE TABLE dbo.[User]
    (
        UserId             int IDENTITY(1,1) NOT NULL CONSTRAINT PK_User PRIMARY KEY,
        RoleId             int NOT NULL,
        FullName           nvarchar(150) NOT NULL,
        Email              nvarchar(255) NOT NULL,
        PasswordHash       nvarchar(255) NOT NULL,
        ContactNumber      nvarchar(30) NULL,
        ProfilePhotoPath   nvarchar(255) NULL,
        NotificationPreferencesJson nvarchar(500) NULL,
        AccountType        nvarchar(30) NOT NULL,
        StudentId          nvarchar(50) NULL,
        FacultyStaffId     nvarchar(50) NULL,
        ProgramDepartment  nvarchar(150) NULL,
        Address            nvarchar(255) NULL,
        AccountStatus      nvarchar(30) NOT NULL CONSTRAINT DF_User_AccountStatus DEFAULT (N'PendingVerification'),
        EmailVerifiedAt    datetime2(0) NULL,
        CreatedAt          datetime2(0) NOT NULL CONSTRAINT DF_User_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt          datetime2(0) NOT NULL CONSTRAINT DF_User_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        TermsAcceptedAt    datetime2(0) NULL,
        CONSTRAINT FK_User_Role FOREIGN KEY (RoleId) REFERENCES dbo.Role(RoleId),
        CONSTRAINT UQ_User_Email UNIQUE (Email),
        CONSTRAINT CK_User_AccountType CHECK (AccountType IN (N'Student', N'FacultyStaff', N'Outsider', N'Operator')),
        CONSTRAINT CK_User_AccountStatus CHECK (AccountStatus IN (N'PendingVerification', N'Active', N'Suspended')),
        CONSTRAINT CK_User_FullName CHECK (LEN(LTRIM(RTRIM(FullName))) > 0),
        CONSTRAINT CK_User_StudentId CHECK (AccountType <> N'Student' OR StudentId IS NOT NULL)
    );
    CREATE UNIQUE INDEX UX_User_StudentId ON dbo.[User](StudentId) WHERE StudentId IS NOT NULL;
    CREATE UNIQUE INDEX UX_User_FacultyStaffId ON dbo.[User](FacultyStaffId) WHERE FacultyStaffId IS NOT NULL;

    CREATE TABLE dbo.UserToken
    (
        UserTokenId     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserToken PRIMARY KEY,
        UserId          int NOT NULL,
        TokenType       nvarchar(30) NOT NULL,
        TokenHash       nvarchar(255) NOT NULL,
        FailedAttempts  int NOT NULL CONSTRAINT DF_UserToken_FailedAttempts DEFAULT (0),
        CreatedAt       datetime2(0) NOT NULL CONSTRAINT DF_UserToken_CreatedAt DEFAULT (SYSUTCDATETIME()),
        ExpiresAt       datetime2(0) NOT NULL,
        UsedAt          datetime2(0) NULL,
        CONSTRAINT FK_UserToken_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT UQ_UserToken_TokenHash UNIQUE (TokenHash),
        CONSTRAINT CK_UserToken_Type CHECK (TokenType IN (N'EmailVerification', N'PasswordReset')),
        CONSTRAINT CK_UserToken_FailedAttempts CHECK (FailedAttempts >= 0)
    );
    CREATE INDEX IX_UserToken_User_Type_Used ON dbo.UserToken(UserId, TokenType, UsedAt);

    CREATE TABLE dbo.UserSession
    (
        SessionId          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserSession PRIMARY KEY,
        UserId             int NOT NULL,
        RefreshTokenHash   nvarchar(255) NOT NULL,
        CreatedAt          datetime2(0) NOT NULL CONSTRAINT DF_UserSession_CreatedAt DEFAULT (SYSUTCDATETIME()),
        ExpiresAt          datetime2(0) NOT NULL,
        LastUsedAt         datetime2(0) NULL,
        RevokedAt          datetime2(0) NULL,
        UserAgent          nvarchar(500) NULL,
        CONSTRAINT FK_UserSession_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT UQ_UserSession_RefreshTokenHash UNIQUE (RefreshTokenHash)
    );
    CREATE INDEX IX_UserSession_User_Expires ON dbo.UserSession(UserId, ExpiresAt);

    CREATE TABLE dbo.Facility
    (
        FacilityId      int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Facility PRIMARY KEY,
        FacilityName    nvarchar(150) NOT NULL,
        CampusName      nvarchar(150) NOT NULL,
        BuildingOrArea  nvarchar(150) NOT NULL,
        LocationNotes  nvarchar(255) NULL,
        Capacity        int NOT NULL,
        Description     nvarchar(max) NULL,
        FacilityStatus nvarchar(20) NOT NULL CONSTRAINT DF_Facility_Status DEFAULT (N'Active'),
        CONSTRAINT CK_Facility_Capacity CHECK (Capacity > 0),
        CONSTRAINT CK_Facility_Status CHECK (FacilityStatus IN (N'Active', N'Inactive'))
    );

    /* The only new table: recurring opening intervals used to calculate open time. */
    CREATE TABLE dbo.FacilityOperatingHours
    (
        OperatingHoursId  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FacilityOperatingHours PRIMARY KEY,
        FacilityId        int NOT NULL,
        DayOfWeek         tinyint NOT NULL, -- .NET convention: Sunday=0 through Saturday=6
        OpeningTime       time(0) NOT NULL,
        ClosingTime       time(0) NOT NULL,
        IsActive          bit NOT NULL CONSTRAINT DF_FacilityOperatingHours_IsActive DEFAULT (1),
        EffectiveFrom     date NULL,
        EffectiveTo       date NULL,
        CONSTRAINT FK_FacilityOperatingHours_Facility FOREIGN KEY (FacilityId) REFERENCES dbo.Facility(FacilityId),
        CONSTRAINT CK_FacilityOperatingHours_Day CHECK (DayOfWeek BETWEEN 0 AND 6),
        CONSTRAINT CK_FacilityOperatingHours_Time CHECK (ClosingTime > OpeningTime),
        CONSTRAINT CK_FacilityOperatingHours_EffectiveDates CHECK (EffectiveTo IS NULL OR EffectiveFrom IS NULL OR EffectiveTo >= EffectiveFrom)
    );
    CREATE INDEX IX_FacilityOperatingHours_Facility_Day ON dbo.FacilityOperatingHours(FacilityId, DayOfWeek, IsActive);

    CREATE TABLE dbo.College
    (
        CollegeId    int IDENTITY(1,1) NOT NULL CONSTRAINT PK_College PRIMARY KEY,
        CollegeName  nvarchar(150) NOT NULL,
        CONSTRAINT UQ_College_CollegeName UNIQUE (CollegeName)
    );

    CREATE TABLE dbo.Organization
    (
        OrganizationId  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Organization PRIMARY KEY,
        CollegeId       int NOT NULL,
        OrganizationName nvarchar(150) NOT NULL,
        AdviserUserId   int NULL,
        OrganizationStatus nvarchar(20) NOT NULL CONSTRAINT DF_Organization_Status DEFAULT (N'Active'),
        CreatedAt       datetime2(0) NOT NULL CONSTRAINT DF_Organization_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_Organization_College FOREIGN KEY (CollegeId) REFERENCES dbo.College(CollegeId),
        CONSTRAINT FK_Organization_Adviser FOREIGN KEY (AdviserUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT UQ_Organization_College_Name UNIQUE (CollegeId, OrganizationName),
        CONSTRAINT CK_Organization_Status CHECK (OrganizationStatus IN (N'Active', N'Inactive'))
    );
    CREATE INDEX IX_Organization_Adviser ON dbo.Organization(AdviserUserId);

    /* One table stores both pending requests and approved organization roles. */
    CREATE TABLE dbo.OrganizationMembership
    (
        MembershipId     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrganizationMembership PRIMARY KEY,
        OrganizationId   int NOT NULL,
        StudentUserId    int NOT NULL,
        MembershipRole   nvarchar(30) NOT NULL,
        MembershipStatus nvarchar(20) NOT NULL CONSTRAINT DF_OrganizationMembership_Status DEFAULT (N'Pending'),
        RequestedAt      datetime2(0) NOT NULL CONSTRAINT DF_OrganizationMembership_RequestedAt DEFAULT (SYSUTCDATETIME()),
        ApprovedByUserId int NULL,
        ApprovedAt       datetime2(0) NULL,
        AdviserNote      nvarchar(500) NULL,
        CONSTRAINT FK_OrganizationMembership_Organization FOREIGN KEY (OrganizationId) REFERENCES dbo.Organization(OrganizationId),
        CONSTRAINT FK_OrganizationMembership_Student FOREIGN KEY (StudentUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_OrganizationMembership_ApprovedBy FOREIGN KEY (ApprovedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_OrganizationMembership_Role CHECK (MembershipRole IN (N'President', N'Vice President', N'Adviser')),
        CONSTRAINT CK_OrganizationMembership_Status CHECK (MembershipStatus IN (N'Pending', N'Active', N'Approved', N'Rejected', N'Revoked'))
    );
    CREATE UNIQUE INDEX UX_OrganizationMembership_CurrentStudent
        ON dbo.OrganizationMembership(StudentUserId)
        WHERE MembershipStatus IN (N'Pending', N'Active');
    CREATE UNIQUE INDEX UX_OrganizationMembership_ActivePresident
        ON dbo.OrganizationMembership(OrganizationId)
        WHERE MembershipStatus = N'Active' AND MembershipRole = N'President';
    CREATE UNIQUE INDEX UX_OrganizationMembership_ActiveVicePresident
        ON dbo.OrganizationMembership(OrganizationId)
        WHERE MembershipStatus = N'Active' AND MembershipRole = N'Vice President';
    CREATE INDEX IX_OrganizationMembership_AdviserQueue
        ON dbo.OrganizationMembership(OrganizationId, MembershipStatus, RequestedAt);

    CREATE TABLE dbo.OrganizationAdviserAssignment
    (
        OrganizationAdviserAssignmentId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrganizationAdviserAssignment PRIMARY KEY,
        OrganizationId int NOT NULL,
        AdviserUserId int NOT NULL,
        AssignedByUserId int NULL,
        AssignedAtUtc datetime2(0) NOT NULL CONSTRAINT DF_OrganizationAdviserAssignment_AssignedAtUtc DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_OrganizationAdviserAssignment_Organization FOREIGN KEY (OrganizationId) REFERENCES dbo.Organization(OrganizationId),
        CONSTRAINT FK_OrganizationAdviserAssignment_Adviser FOREIGN KEY (AdviserUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_OrganizationAdviserAssignment_AssignedBy FOREIGN KEY (AssignedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT UQ_OrganizationAdviserAssignment_Organization_Adviser UNIQUE (OrganizationId, AdviserUserId)
    );
    CREATE INDEX IX_OrganizationAdviserAssignment_AdviserUserId
        ON dbo.OrganizationAdviserAssignment(AdviserUserId);

    CREATE TABLE dbo.Booking
    (
        BookingId                 int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Booking PRIMARY KEY,
        UserId                    int NOT NULL,
        ApprovedByUserId          int NULL,
        OrganizationId            int NULL,
        BookingTitle              nvarchar(200) NOT NULL,
        BookingFor                nvarchar(30) NOT NULL,
        OrganizationDepartment   nvarchar(150) NULL,
        RequesterName             nvarchar(150) NOT NULL,
        RequesterContactNumber    nvarchar(30) NOT NULL,
        RequesterAddress          nvarchar(255) NOT NULL,
        Purpose                   nvarchar(max) NOT NULL,
        NumberOfAttendees         int NOT NULL,
        BookingStatus             nvarchar(30) NOT NULL CONSTRAINT DF_Booking_Status DEFAULT (N'Submitted'),
        TotalFeeAmount            decimal(12,2) NOT NULL CONSTRAINT DF_Booking_TotalFee DEFAULT (0),
        DepositRequiredAmount     decimal(12,2) NOT NULL CONSTRAINT DF_Booking_Deposit DEFAULT (0),
        DisclosureVersion         nvarchar(50) NOT NULL,
        DisclosureAcceptedAt      datetime2(0) NOT NULL,
        DateSubmitted             datetime2(0) NOT NULL CONSTRAINT DF_Booking_DateSubmitted DEFAULT (SYSUTCDATETIME()),
        DecisionDate              datetime2(0) NULL,
        CorrectionDeadlineAt      datetime2(0) NULL,
        DepositDeadlineAt          datetime2(0) NULL,
        ConfirmedAt               datetime2(0) NULL,
        CancelledAt               datetime2(0) NULL,
        CancellationReason        nvarchar(1000) NULL,
        RejectionReason           nvarchar(1000) NULL,
        CONSTRAINT FK_Booking_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_Booking_ApprovedBy FOREIGN KEY (ApprovedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_Booking_Organization FOREIGN KEY (OrganizationId) REFERENCES dbo.Organization(OrganizationId),
        CONSTRAINT CK_Booking_BookingFor CHECK (BookingFor IN (N'Personal', N'Organization', N'FacultyStaff', N'Outsider')),
        CONSTRAINT CK_Booking_Status CHECK (BookingStatus IN (N'Submitted', N'UnderReview', N'NeedsCorrection', N'Approved', N'AwaitingDeposit', N'Confirmed', N'Ready', N'Completed', N'Rejected', N'Cancelled', N'Expired')),
        CONSTRAINT CK_Booking_Attendees CHECK (NumberOfAttendees > 0),
        CONSTRAINT CK_Booking_Fees CHECK (TotalFeeAmount >= 0 AND DepositRequiredAmount >= 0 AND DepositRequiredAmount <= TotalFeeAmount),
        CONSTRAINT CK_Booking_Organization CHECK ((BookingFor = N'Organization' AND OrganizationId IS NOT NULL) OR (BookingFor <> N'Organization' AND OrganizationId IS NULL))
    );
    CREATE INDEX IX_Booking_User_DateSubmitted ON dbo.Booking(UserId, DateSubmitted DESC);
    CREATE INDEX IX_Booking_Status_DateSubmitted ON dbo.Booking(BookingStatus, DateSubmitted);

    /* One row per requested day/time range; all rows belong to the parent event. */
    CREATE TABLE dbo.BookingSchedule
    (
        ScheduleId   int IDENTITY(1,1) NOT NULL CONSTRAINT PK_BookingSchedule PRIMARY KEY,
        BookingId    int NOT NULL,
        FacilityId   int NOT NULL,
        ScheduleDate date NOT NULL,
        StartTime    time(0) NOT NULL,
        EndTime      time(0) NOT NULL,
        Remarks      nvarchar(500) NULL,
        CONSTRAINT FK_BookingSchedule_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_BookingSchedule_Facility FOREIGN KEY (FacilityId) REFERENCES dbo.Facility(FacilityId),
        CONSTRAINT CK_BookingSchedule_Time CHECK (EndTime > StartTime)
    );
    CREATE INDEX IX_BookingSchedule_Facility_Date_Time
        ON dbo.BookingSchedule(FacilityId, ScheduleDate, StartTime, EndTime);
    CREATE INDEX IX_BookingSchedule_Booking ON dbo.BookingSchedule(BookingId, ScheduleDate);

    CREATE TABLE dbo.BookingStatusHistory
    (
        StatusHistoryId  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_BookingStatusHistory PRIMARY KEY,
        BookingId        int NOT NULL,
        ChangedByUserId  int NULL,
        PreviousStatus   nvarchar(30) NULL,
        NewStatus        nvarchar(30) NOT NULL,
        Note             nvarchar(max) NULL,
        ChangedAt        datetime2(0) NOT NULL CONSTRAINT DF_BookingStatusHistory_ChangedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_BookingStatusHistory_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_BookingStatusHistory_User FOREIGN KEY (ChangedByUserId) REFERENCES dbo.[User](UserId)
    );
    CREATE INDEX IX_BookingStatusHistory_Booking_ChangedAt ON dbo.BookingStatusHistory(BookingId, ChangedAt);

    CREATE TABLE dbo.Equipment
    (
        EquipmentId       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Equipment PRIMARY KEY,
        EquipmentName     nvarchar(150) NOT NULL,
        Description       nvarchar(max) NULL,
        AvailableQuantity int NOT NULL CONSTRAINT DF_Equipment_AvailableQuantity DEFAULT (0),
        Condition         nvarchar(100) NULL,
        EquipmentStatus   nvarchar(20) NOT NULL CONSTRAINT DF_Equipment_Status DEFAULT (N'Active'),
        DateAdded         datetime2(0) NOT NULL CONSTRAINT DF_Equipment_DateAdded DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Equipment_Quantity CHECK (AvailableQuantity >= 0),
        CONSTRAINT CK_Equipment_Status CHECK (EquipmentStatus IN (N'Active', N'Inactive', N'Unavailable'))
    );

    CREATE TABLE dbo.EquipmentRequest
    (
        RequestId         int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EquipmentRequest PRIMARY KEY,
        BookingId         int NOT NULL,
        ReviewedByUserId  int NULL,
        RequestDate       datetime2(0) NOT NULL CONSTRAINT DF_EquipmentRequest_Date DEFAULT (SYSUTCDATETIME()),
        RequestStatus     nvarchar(30) NOT NULL CONSTRAINT DF_EquipmentRequest_Status DEFAULT (N'Pending'),
        ReviewedAt        datetime2(0) NULL,
        Remarks           nvarchar(max) NULL,
        CONSTRAINT FK_EquipmentRequest_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_EquipmentRequest_Reviewer FOREIGN KEY (ReviewedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_EquipmentRequest_Status CHECK (RequestStatus IN (N'Pending', N'Approved', N'PartiallyIssued', N'Issued', N'Returned', N'Cancelled'))
    );
    CREATE INDEX IX_EquipmentRequest_Booking ON dbo.EquipmentRequest(BookingId);

    CREATE TABLE dbo.EquipmentRequestDetail
    (
        RequestDetailId  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EquipmentRequestDetail PRIMARY KEY,
        RequestId        int NOT NULL,
        EquipmentId      int NOT NULL,
        Quantity         int NOT NULL,
        QuantityApproved int NULL,
        QuantityIssued   int NOT NULL CONSTRAINT DF_EquipmentRequestDetail_Issued DEFAULT (0),
        QuantityReturned int NOT NULL CONSTRAINT DF_EquipmentRequestDetail_Returned DEFAULT (0),
        ReturnCondition  nvarchar(100) NULL,
        DamageChargeAmount decimal(12,2) NOT NULL CONSTRAINT DF_EquipmentRequestDetail_DamageChargeAmount DEFAULT (0),
        Remarks          nvarchar(max) NULL,
        CONSTRAINT FK_EquipmentRequestDetail_Request FOREIGN KEY (RequestId) REFERENCES dbo.EquipmentRequest(RequestId),
        CONSTRAINT FK_EquipmentRequestDetail_Equipment FOREIGN KEY (EquipmentId) REFERENCES dbo.Equipment(EquipmentId),
        CONSTRAINT CK_EquipmentRequestDetail_Quantity CHECK (Quantity > 0),
        CONSTRAINT CK_EquipmentRequestDetail_Approved CHECK (QuantityApproved IS NULL OR QuantityApproved >= 0),
        CONSTRAINT CK_EquipmentRequestDetail_Issued CHECK (QuantityIssued >= 0),
        CONSTRAINT CK_EquipmentRequestDetail_Returned CHECK (QuantityReturned >= 0 AND QuantityReturned <= QuantityIssued),
        CONSTRAINT CK_EquipmentRequestDetail_DamageChargeAmount CHECK (DamageChargeAmount >= 0)
    );
    CREATE UNIQUE INDEX UX_EquipmentRequestDetail_Request_Equipment ON dbo.EquipmentRequestDetail(RequestId, EquipmentId);

    CREATE TABLE dbo.MaintenanceCategory
    (
        CategoryId          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_MaintenanceCategory PRIMARY KEY,
        CategoryName        nvarchar(150) NOT NULL,
        CategoryDescription nvarchar(max) NULL,
        CategoryStatus      nvarchar(20) NOT NULL CONSTRAINT DF_MaintenanceCategory_Status DEFAULT (N'Active'),
        CONSTRAINT UQ_MaintenanceCategory_Name UNIQUE (CategoryName),
        CONSTRAINT CK_MaintenanceCategory_Status CHECK (CategoryStatus IN (N'Active', N'Inactive'))
    );

    /* Maintenance rows also carry operator assignments and public calendar blocks. */
    CREATE TABLE dbo.Maintenance
    (
        MaintenanceId       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Maintenance PRIMARY KEY,
        CategoryId          int NOT NULL,
        FacilityId          int NULL,
        BookingId           int NULL,
        ReportedByUserId    int NOT NULL,
        AssignedToUserId    int NULL,
        MaintenanceTitle    nvarchar(200) NOT NULL,
        Description         nvarchar(max) NOT NULL,
        Priority            nvarchar(20) NOT NULL,
        MaintenanceStatus   nvarchar(30) NOT NULL CONSTRAINT DF_Maintenance_Status DEFAULT (N'Reported'),
        DateReported        datetime2(0) NOT NULL CONSTRAINT DF_Maintenance_DateReported DEFAULT (SYSUTCDATETIME()),
        ScheduledStartAt    datetime2(0) NULL,
        ScheduledEndAt      datetime2(0) NULL,
        CompletionDate      datetime2(0) NULL,
        IsCalendarBlock     bit NOT NULL CONSTRAINT DF_Maintenance_IsCalendarBlock DEFAULT (0),
        PublicReason        nvarchar(200) NULL,
        PublicDescription   nvarchar(1000) NULL,
        Remarks             nvarchar(max) NULL,
        CONSTRAINT FK_Maintenance_Category FOREIGN KEY (CategoryId) REFERENCES dbo.MaintenanceCategory(CategoryId),
        CONSTRAINT FK_Maintenance_Facility FOREIGN KEY (FacilityId) REFERENCES dbo.Facility(FacilityId),
        CONSTRAINT FK_Maintenance_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_Maintenance_ReportedBy FOREIGN KEY (ReportedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_Maintenance_AssignedTo FOREIGN KEY (AssignedToUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_Maintenance_Priority CHECK (Priority IN (N'Low', N'Medium', N'High')),
        CONSTRAINT CK_Maintenance_Status CHECK (MaintenanceStatus IN (N'Reported', N'Assigned', N'InProgress', N'Completed', N'Cancelled', N'Blocked')),
        CONSTRAINT CK_Maintenance_Schedule CHECK (ScheduledEndAt IS NULL OR ScheduledStartAt IS NULL OR ScheduledEndAt > ScheduledStartAt),
        CONSTRAINT CK_Maintenance_CalendarBlock CHECK (IsCalendarBlock = 0 OR (FacilityId IS NOT NULL AND ScheduledStartAt IS NOT NULL AND ScheduledEndAt IS NOT NULL AND PublicReason IS NOT NULL))
    );
    CREATE INDEX IX_Maintenance_Facility_BlockRange
        ON dbo.Maintenance(FacilityId, ScheduledStartAt, ScheduledEndAt)
        WHERE IsCalendarBlock = 1;
    CREATE INDEX IX_Maintenance_AssignedTo_Status ON dbo.Maintenance(AssignedToUserId, MaintenanceStatus);

    /* One row per cashier transaction stage: Deposit, Balance, or Refund. */
    CREATE TABLE dbo.Payment
    (
        PaymentId        int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Payment PRIMARY KEY,
        BookingId        int NOT NULL,
        PaymentType      nvarchar(20) NOT NULL,
        VerifiedByUserId int NULL,
        AmountDue        decimal(12,2) NOT NULL,
        AmountPaid       decimal(12,2) NULL,
        PaymentMethod    nvarchar(20) NULL,
        ReceiptNumber    nvarchar(100) NULL,
        ReceiptProofPath nvarchar(500) NULL,
        ReceiptProofContentType nvarchar(100) NULL,
        PaymentStatus    nvarchar(30) NOT NULL CONSTRAINT DF_Payment_Status DEFAULT (N'PendingVerification'),
        SubmittedAt      datetime2(0) NULL,
        VerifiedAt       datetime2(0) NULL,
        Remarks          nvarchar(max) NULL,
        CONSTRAINT FK_Payment_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_Payment_VerifiedBy FOREIGN KEY (VerifiedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_Payment_Type CHECK (PaymentType IN (N'Deposit', N'Balance', N'Refund')),
        CONSTRAINT CK_Payment_Amounts CHECK (AmountDue >= 0 AND (AmountPaid IS NULL OR AmountPaid >= 0)),
        CONSTRAINT CK_Payment_Status CHECK (PaymentStatus IN (N'PendingVerification', N'Verified', N'Rejected', N'Refunded'))
    );
    CREATE UNIQUE INDEX UX_Payment_ReceiptNumber ON dbo.Payment(ReceiptNumber) WHERE ReceiptNumber IS NOT NULL;
    CREATE INDEX IX_Payment_Booking_Type_Status ON dbo.Payment(BookingId, PaymentType, PaymentStatus);

    CREATE TABLE dbo.Feedback
    (
        FeedbackId       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Feedback PRIMARY KEY,
        UserId           int NOT NULL,
        BookingId        int NOT NULL,
        FeedbackType     nvarchar(50) NOT NULL,
        Rating           int NOT NULL,
        Message          nvarchar(max) NOT NULL,
        DateSubmitted    datetime2(0) NOT NULL CONSTRAINT DF_Feedback_DateSubmitted DEFAULT (SYSUTCDATETIME()),
        FeedbackStatus   nvarchar(30) NOT NULL CONSTRAINT DF_Feedback_Status DEFAULT (N'Visible'),
        AdminResponse    nvarchar(max) NULL,
        RespondedByUserId int NULL,
        RespondedAt      datetime2(0) NULL,
        CONSTRAINT FK_Feedback_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_Feedback_Booking FOREIGN KEY (BookingId) REFERENCES dbo.Booking(BookingId),
        CONSTRAINT FK_Feedback_RespondedBy FOREIGN KEY (RespondedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT UQ_Feedback_User_Booking_Type UNIQUE (UserId, BookingId, FeedbackType),
        CONSTRAINT CK_Feedback_Rating CHECK (Rating BETWEEN 1 AND 5),
        CONSTRAINT CK_Feedback_Status CHECK (FeedbackStatus IN (N'Visible', N'Hidden', N'Reviewed', N'AwaitingAdmin', N'AwaitingUser', N'Completed'))
    );

    CREATE TABLE dbo.FeedbackMessage
    (
        FeedbackMessageId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FeedbackMessage PRIMARY KEY,
        FeedbackId int NOT NULL,
        SenderUserId int NULL,
        SenderRole nvarchar(20) NOT NULL,
        Message nvarchar(4000) NOT NULL,
        SentAt datetime2(0) NOT NULL,
        CONSTRAINT FK_FeedbackMessage_Feedback FOREIGN KEY (FeedbackId) REFERENCES dbo.Feedback(FeedbackId) ON DELETE CASCADE,
        CONSTRAINT FK_FeedbackMessage_User FOREIGN KEY (SenderUserId) REFERENCES dbo.[User](UserId) ON DELETE SET NULL
    );
    CREATE INDEX IX_FeedbackMessage_FeedbackId_SentAt ON dbo.FeedbackMessage(FeedbackId, SentAt);
    CREATE INDEX IX_FeedbackMessage_SenderUserId ON dbo.FeedbackMessage(SenderUserId);

    CREATE TABLE dbo.Announcement
    (
        AnnouncementId      int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Announcement PRIMARY KEY,
        CreatedByUserId     int NOT NULL,
        AnnouncementTitle  nvarchar(200) NOT NULL,
        AnnouncementMessage nvarchar(max) NOT NULL,
        AnnouncementType   nvarchar(50) NOT NULL,
        TargetAudience     nvarchar(30) NOT NULL CONSTRAINT DF_Announcement_Audience DEFAULT (N'All'),
        DatePublished      datetime2(0) NOT NULL CONSTRAINT DF_Announcement_DatePublished DEFAULT (SYSUTCDATETIME()),
        ExpirationDate     datetime2(0) NULL,
        AnnouncementStatus nvarchar(30) NOT NULL CONSTRAINT DF_Announcement_Status DEFAULT (N'Published'),
        CONSTRAINT FK_Announcement_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_Announcement_Audience CHECK (TargetAudience IN (N'All', N'Student', N'FacultyStaff', N'Outsider', N'Operator')),
        CONSTRAINT CK_Announcement_Status CHECK (AnnouncementStatus IN (N'Draft', N'Published', N'Archived')),
        CONSTRAINT CK_Announcement_Expiration CHECK (ExpirationDate IS NULL OR ExpirationDate >= DatePublished)
    );

    CREATE TABLE dbo.Notification
    (
        NotificationId     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notification PRIMARY KEY,
        UserId             int NOT NULL,
        NotificationTitle  nvarchar(200) NOT NULL,
        NotificationMessage nvarchar(max) NOT NULL,
        NotificationType   nvarchar(50) NOT NULL,
        RelatedEntityType  nvarchar(50) NULL,
        RelatedEntityId    int NULL,
        DateCreated        datetime2(0) NOT NULL CONSTRAINT DF_Notification_DateCreated DEFAULT (SYSUTCDATETIME()),
        IsRead             bit NOT NULL CONSTRAINT DF_Notification_IsRead DEFAULT (0),
        DateRead           datetime2(0) NULL,
        IsArchived         bit NOT NULL CONSTRAINT DF_Notification_IsArchived DEFAULT (0),
        ArchivedAt         datetime2(0) NULL,
        CONSTRAINT FK_Notification_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId)
    );
    CREATE INDEX IX_Notification_User_Read_Archived_Date ON dbo.Notification(UserId, IsRead, IsArchived, DateCreated DESC);

    CREATE TABLE dbo.AuditLog
    (
        LogId              int IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuditLog PRIMARY KEY,
        UserId             int NULL,
        ActionType         nvarchar(100) NOT NULL,
        EntityName         nvarchar(100) NOT NULL,
        RecordId           int NULL,
        ActionDescription  nvarchar(max) NOT NULL,
        OldValues          nvarchar(max) NULL,
        NewValues          nvarchar(max) NULL,
        IPAddress          nvarchar(50) NULL,
        ActionDate         datetime2(0) NOT NULL CONSTRAINT DF_AuditLog_ActionDate DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AuditLog_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId)
    );
    CREATE INDEX IX_AuditLog_ActionDate ON dbo.AuditLog(ActionDate DESC);
    CREATE INDEX IX_AuditLog_Entity ON dbo.AuditLog(EntityName, RecordId, ActionDate DESC);

    INSERT INTO dbo.Role (RoleName, Description)
    VALUES (N'Member', N'Publicly registered user'),
           (N'Admin', N'System administrator'),
           (N'Operator', N'Gym operations staff');

    INSERT INTO dbo.MaintenanceCategory (CategoryName, CategoryDescription)
    VALUES (N'Facility Block', N'Public facility closure or maintenance block'),
           (N'Event Setup', N'Event setup and preparation work'),
           (N'Equipment', N'Equipment preparation, return, or condition check'),
           (N'Technical', N'Sound, display, lighting, and technical setup'),
           (N'Cleanliness', N'Cleaning and post-event cleanup'),
           (N'Repair', N'Facility or equipment repair'),
           (N'Damage', N'Inspection and reporting of damage');

    /* The project has one known gym. Seed it once; users do not manage a
       collection of facilities. 06:00-22:00 is the provisional daily window
       and can be adjusted per day in Admin > Calendar. */
    INSERT INTO dbo.Facility (FacilityName, CampusName, BuildingOrArea, Capacity, Description, FacilityStatus)
    VALUES (N'KALAMPUSAN Gym', N'CTU Argao', N'Gymnasium', 1000,
            N'Single campus gym used for school and personal booking requests.', N'Active');

    DECLARE @KalampusanGymId int = CONVERT(int, SCOPE_IDENTITY());
    INSERT INTO dbo.FacilityOperatingHours (FacilityId, DayOfWeek, OpeningTime, ClosingTime, IsActive)
    VALUES (@KalampusanGymId, 0, '06:00', '22:00', 1),
           (@KalampusanGymId, 1, '06:00', '22:00', 1),
           (@KalampusanGymId, 2, '06:00', '22:00', 1),
           (@KalampusanGymId, 3, '06:00', '22:00', 1),
           (@KalampusanGymId, 4, '06:00', '22:00', 1),
           (@KalampusanGymId, 5, '06:00', '22:00', 1),
           (@KalampusanGymId, 6, '06:00', '22:00', 1);

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

/* Confirm the clean baseline was created. Only the single known KALAMPUSAN
   Gym and its provisional weekly hours are seeded; no sample bookings,
   organizations, users, or payments are inserted. */
SELECT s.name AS SchemaName, t.name AS TableName
FROM sys.tables AS t
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
WHERE s.name = N'dbo'
ORDER BY t.name;
GO
