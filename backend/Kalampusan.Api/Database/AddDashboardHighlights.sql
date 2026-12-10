/* Run this script while connected to the KalampusanDB database. Safe to run again. */
USE [KalampusanDB];
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.DashboardHighlight', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DashboardHighlight
    (
        DashboardHighlightId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_DashboardHighlight PRIMARY KEY,
        CreatedByUserId int NOT NULL,
        Title nvarchar(160) NOT NULL,
        Description nvarchar(500) NOT NULL CONSTRAINT DF_DashboardHighlight_Description DEFAULT (N''),
        AltText nvarchar(250) NOT NULL,
        TargetAudience nvarchar(30) NOT NULL CONSTRAINT DF_DashboardHighlight_TargetAudience DEFAULT (N'All'),
        ImagePath nvarchar(500) NOT NULL,
        ContentType nvarchar(50) NOT NULL,
        SeedKey nvarchar(50) NULL,
        DisplayOrder int NOT NULL CONSTRAINT DF_DashboardHighlight_DisplayOrder DEFAULT (0),
        StartsAtUtc datetime2 NULL,
        ExpiresAtUtc datetime2 NULL,
        IsActive bit NOT NULL CONSTRAINT DF_DashboardHighlight_IsActive DEFAULT (1),
        CreatedAtUtc datetime2 NOT NULL CONSTRAINT DF_DashboardHighlight_CreatedAtUtc DEFAULT (SYSUTCDATETIME()),
        UpdatedAtUtc datetime2 NOT NULL CONSTRAINT DF_DashboardHighlight_UpdatedAtUtc DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_DashboardHighlight_User FOREIGN KEY (CreatedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_DashboardHighlight_TargetAudience CHECK (TargetAudience IN (N'All', N'Student', N'FacultyStaff', N'Outsider')),
        CONSTRAINT CK_DashboardHighlight_DisplayOrder CHECK (DisplayOrder BETWEEN 0 AND 1000),
        CONSTRAINT CK_DashboardHighlight_DateRange CHECK (ExpiresAtUtc IS NULL OR StartsAtUtc IS NULL OR ExpiresAtUtc > StartsAtUtc)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DashboardHighlight') AND name = N'IX_DashboardHighlight_IsActive_TargetAudience_DisplayOrder')
    CREATE INDEX IX_DashboardHighlight_IsActive_TargetAudience_DisplayOrder ON dbo.DashboardHighlight(IsActive, TargetAudience, DisplayOrder);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DashboardHighlight') AND name = N'UX_DashboardHighlight_SeedKey')
    CREATE UNIQUE INDEX UX_DashboardHighlight_SeedKey ON dbo.DashboardHighlight(SeedKey) WHERE SeedKey IS NOT NULL;

DECLARE @AdminUserId int = (SELECT TOP (1) u.UserId FROM dbo.[User] AS u INNER JOIN dbo.[Role] AS r ON r.RoleId = u.RoleId WHERE r.RoleName = N'Admin' ORDER BY u.UserId);
IF @AdminUserId IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.DashboardHighlight WHERE SeedKey = N'gym-entrance')
        INSERT dbo.DashboardHighlight (CreatedByUserId, Title, Description, AltText, TargetAudience, ImagePath, ContentType, SeedKey, DisplayOrder, IsActive)
        VALUES (@AdminUserId, N'Gym entrance', N'CTU Argao Campus', N'Entrance to the CTU Argao gym', N'All', N'uploads/dashboard-highlights/gym-entrance.jpg', N'image/jpeg', N'gym-entrance', 10, 1);
    IF NOT EXISTS (SELECT 1 FROM dbo.DashboardHighlight WHERE SeedKey = N'gym-interior')
        INSERT dbo.DashboardHighlight (CreatedByUserId, Title, Description, AltText, TargetAudience, ImagePath, ContentType, SeedKey, DisplayOrder, IsActive)
        VALUES (@AdminUserId, N'Inside the gym', N'Ready for campus events', N'The gym set up with chairs for a campus event', N'All', N'uploads/dashboard-highlights/gym-interior.jpg', N'image/jpeg', N'gym-interior', 20, 1);
    IF NOT EXISTS (SELECT 1 FROM dbo.DashboardHighlight WHERE SeedKey = N'cyber-days-2026')
        INSERT dbo.DashboardHighlight (CreatedByUserId, Title, Description, AltText, TargetAudience, ImagePath, ContentType, SeedKey, DisplayOrder, ExpiresAtUtc, IsActive)
        VALUES (@AdminUserId, N'Cyber Days 2026', N'November 24–25', N'Students and faculty at Cyber Days 2026', N'All', N'uploads/dashboard-highlights/cyber-days-2026.jpg', N'image/jpeg', N'cyber-days-2026', 30, CONVERT(datetime2, N'2026-11-26T00:00:00'), 1);
END;

COMMIT TRANSACTION;
