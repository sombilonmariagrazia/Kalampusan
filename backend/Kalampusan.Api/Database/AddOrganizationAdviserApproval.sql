USE [KalampusanGymBookingDB];
GO

IF OBJECT_ID(N'dbo.Organization', N'U') IS NULL
    THROW 51000, 'dbo.Organization was not found. Check the database name and existing schema before applying this script.', 1;
IF COL_LENGTH(N'dbo.Organization', N'OrganizationId') IS NULL
    THROW 51001, 'dbo.Organization.OrganizationId was not found. Update the script to match the existing primary key before applying.', 1;
IF COL_LENGTH(N'dbo.Organization', N'OrganizationName') IS NULL
    THROW 51002, 'dbo.Organization.OrganizationName was not found. Update the API mapping and script to match the existing organization name column.', 1;
IF OBJECT_ID(N'dbo.User', N'U') IS NULL OR COL_LENGTH(N'dbo.User', N'UserId') IS NULL
    THROW 51003, 'dbo.User(UserId) was not found. Check the existing user table before applying.', 1;
GO

IF COL_LENGTH(N'dbo.Organization', N'AdviserUserId') IS NULL
    ALTER TABLE dbo.Organization ADD AdviserUserId INT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Organization_AdviserUser')
    ALTER TABLE dbo.Organization WITH CHECK
        ADD CONSTRAINT FK_Organization_AdviserUser FOREIGN KEY (AdviserUserId) REFERENCES dbo.[User](UserId);
GO

IF OBJECT_ID(N'dbo.OrganizationMembershipApproval', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrganizationMembershipApproval
    (
        MembershipRequestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrganizationMembershipApproval PRIMARY KEY,
        OrganizationId INT NOT NULL,
        StudentUserId INT NOT NULL,
        RequestedRole NVARCHAR(20) NOT NULL,
        [Status] NVARCHAR(20) NOT NULL CONSTRAINT DF_OrganizationMembershipApproval_Status DEFAULT (N'Pending'),
        RequestedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_OrganizationMembershipApproval_RequestedAtUtc DEFAULT (SYSUTCDATETIME()),
        ReviewedByUserId INT NULL,
        ReviewedAtUtc DATETIME2 NULL,
        AdviserNote NVARCHAR(500) NULL,
        CONSTRAINT FK_OrganizationMembershipApproval_Organization FOREIGN KEY (OrganizationId) REFERENCES dbo.Organization(OrganizationId),
        CONSTRAINT FK_OrganizationMembershipApproval_Student FOREIGN KEY (StudentUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT FK_OrganizationMembershipApproval_Reviewer FOREIGN KEY (ReviewedByUserId) REFERENCES dbo.[User](UserId),
        CONSTRAINT CK_OrganizationMembershipApproval_Role CHECK (RequestedRole IN (N'Leader', N'Assistant')),
        CONSTRAINT CK_OrganizationMembershipApproval_Status CHECK ([Status] IN (N'Pending', N'Active', N'Rejected', N'Revoked'))
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.OrganizationMembershipApproval') AND name = N'UX_OrgMembershipApproval_CurrentPerStudent')
    CREATE UNIQUE INDEX UX_OrgMembershipApproval_CurrentPerStudent
        ON dbo.OrganizationMembershipApproval(OrganizationId, StudentUserId)
        WHERE [Status] IN (N'Pending', N'Active');
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.OrganizationMembershipApproval') AND name = N'UX_OrgMembershipApproval_OneActiveLeader')
    CREATE UNIQUE INDEX UX_OrgMembershipApproval_OneActiveLeader
        ON dbo.OrganizationMembershipApproval(OrganizationId)
        WHERE [Status] = N'Active' AND RequestedRole = N'Leader';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.OrganizationMembershipApproval') AND name = N'IX_OrgMembershipApproval_AdviserQueue')
    CREATE INDEX IX_OrgMembershipApproval_AdviserQueue
        ON dbo.OrganizationMembershipApproval(OrganizationId, [Status], RequestedAtUtc);
GO
