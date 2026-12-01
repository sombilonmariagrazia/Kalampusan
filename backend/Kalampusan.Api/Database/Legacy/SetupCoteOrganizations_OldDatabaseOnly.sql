/*
   Creates or upgrades the organization catalog and adviser-approved student
   membership tables expected by AuthDbContext. Add real organizations through
   the Admin portal; this script intentionally does not seed sample names.

   Run in SSMS against KalampusanGymBookingDB after checking the preflight query
   in the file notes. This script references dbo.[User], matching AuthDbContext.

   Before applying to a database that already has membership rows, check for
   cross-organization duplicates. The unique index below intentionally blocks
   more than one pending/active organization per student; do not delete rows
   automatically to make the script pass.

   SELECT StudentUserId, COUNT(*) AS PendingOrActiveMemberships
   FROM dbo.OrganizationMembershipApproval
   WHERE [Status] IN ('Pending', 'Active')
   GROUP BY StudentUserId
   HAVING COUNT(*) > 1;
*/
USE [KalampusanGymBookingDB];
GO

IF OBJECT_ID(N'dbo.[User]', N'U') IS NULL
    THROW 51110, 'dbo.User was not found. Select the database used by the Kalampusan API before running this script.', 1;
GO

SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.Organization', N'U') IS NULL
    BEGIN
        CREATE TABLE [dbo].[Organization] (
            [OrganizationId] int IDENTITY(1,1) NOT NULL,
            [OrganizationName] nvarchar(150) NOT NULL,
            [AdviserUserId] int NULL,
            CONSTRAINT [PK_Organization] PRIMARY KEY ([OrganizationId]),
            CONSTRAINT [UQ_Organization_OrganizationName] UNIQUE ([OrganizationName]),
            CONSTRAINT [FK_Organization_User_AdviserUserId]
                FOREIGN KEY ([AdviserUserId]) REFERENCES [dbo].[User] ([UserId])
        );
    END;

    IF COL_LENGTH(N'dbo.Organization', N'AdviserUserId') IS NULL
        ALTER TABLE [dbo].[Organization] ADD [AdviserUserId] int NULL;

    IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE [name] = N'FK_Organization_User_AdviserUserId'
          AND [parent_object_id] = OBJECT_ID(N'dbo.Organization')
    )
        ALTER TABLE [dbo].[Organization] WITH CHECK
            ADD CONSTRAINT [FK_Organization_User_AdviserUserId]
            FOREIGN KEY ([AdviserUserId]) REFERENCES [dbo].[User] ([UserId]);

    IF OBJECT_ID(N'dbo.OrganizationMembershipApproval', N'U') IS NULL
    BEGIN
        CREATE TABLE [dbo].[OrganizationMembershipApproval] (
            [MembershipRequestId] int IDENTITY(1,1) NOT NULL,
            [OrganizationId] int NOT NULL,
            [StudentUserId] int NOT NULL,
            [RequestedRole] nvarchar(20) NOT NULL,
            [Status] nvarchar(20) NOT NULL CONSTRAINT [DF_OrganizationMembershipApproval_Status] DEFAULT ('Pending'),
            [RequestedAtUtc] datetime2 NOT NULL CONSTRAINT [DF_OrganizationMembershipApproval_RequestedAtUtc] DEFAULT (SYSUTCDATETIME()),
            [ReviewedByUserId] int NULL,
            [ReviewedAtUtc] datetime2 NULL,
            [AdviserNote] nvarchar(500) NULL,
            CONSTRAINT [PK_OrganizationMembershipApproval] PRIMARY KEY ([MembershipRequestId]),
            CONSTRAINT [FK_OrganizationMembershipApproval_Organization_OrganizationId]
                FOREIGN KEY ([OrganizationId]) REFERENCES [dbo].[Organization] ([OrganizationId]),
            CONSTRAINT [FK_OrganizationMembershipApproval_User_StudentUserId]
                FOREIGN KEY ([StudentUserId]) REFERENCES [dbo].[User] ([UserId]),
            CONSTRAINT [FK_OrganizationMembershipApproval_User_ReviewedByUserId]
                FOREIGN KEY ([ReviewedByUserId]) REFERENCES [dbo].[User] ([UserId])
        );
    END;

    IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE [name] = N'FK_OrganizationMembershipApproval_Organization_OrganizationId'
          AND [parent_object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        ALTER TABLE [dbo].[OrganizationMembershipApproval] WITH CHECK
            ADD CONSTRAINT [FK_OrganizationMembershipApproval_Organization_OrganizationId]
            FOREIGN KEY ([OrganizationId]) REFERENCES [dbo].[Organization] ([OrganizationId]);

    IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE [name] = N'FK_OrganizationMembershipApproval_User_StudentUserId'
          AND [parent_object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        ALTER TABLE [dbo].[OrganizationMembershipApproval] WITH CHECK
            ADD CONSTRAINT [FK_OrganizationMembershipApproval_User_StudentUserId]
            FOREIGN KEY ([StudentUserId]) REFERENCES [dbo].[User] ([UserId]);

    IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE [name] = N'FK_OrganizationMembershipApproval_User_ReviewedByUserId'
          AND [parent_object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        ALTER TABLE [dbo].[OrganizationMembershipApproval] WITH CHECK
            ADD CONSTRAINT [FK_OrganizationMembershipApproval_User_ReviewedByUserId]
            FOREIGN KEY ([ReviewedByUserId]) REFERENCES [dbo].[User] ([UserId]);

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE [name] = N'IX_OrganizationMembershipApproval_OrganizationId_StudentUserId_Status'
          AND [object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        CREATE INDEX [IX_OrganizationMembershipApproval_OrganizationId_StudentUserId_Status]
            ON [dbo].[OrganizationMembershipApproval] ([OrganizationId], [StudentUserId], [Status]);

    /*
       A student may have only one active or pending organization membership
       across all organizations. Remove the older per-organization index first.
    */
    IF EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE [name] = N'IX_OrganizationMembershipApproval_OrganizationId_StudentUserId'
          AND [object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        DROP INDEX [IX_OrganizationMembershipApproval_OrganizationId_StudentUserId]
            ON [dbo].[OrganizationMembershipApproval];

    IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE [name] = N'IX_OrganizationMembershipApproval_StudentUserId_PendingOrActive'
          AND [object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        CREATE UNIQUE INDEX [IX_OrganizationMembershipApproval_StudentUserId_PendingOrActive]
            ON [dbo].[OrganizationMembershipApproval] ([StudentUserId])
            WHERE [Status] IN ('Pending', 'Active');

    IF EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE [name] = N'IX_OrganizationMembershipApproval_OrganizationId'
          AND [object_id] = OBJECT_ID(N'dbo.OrganizationMembershipApproval')
    )
        DROP INDEX [IX_OrganizationMembershipApproval_OrganizationId]
            ON [dbo].[OrganizationMembershipApproval];

    CREATE UNIQUE INDEX [IX_OrganizationMembershipApproval_OrganizationId]
        ON [dbo].[OrganizationMembershipApproval] ([OrganizationId])
        WHERE [Status] = 'Active' AND [RequestedRole] IN ('Leader', 'President');

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
