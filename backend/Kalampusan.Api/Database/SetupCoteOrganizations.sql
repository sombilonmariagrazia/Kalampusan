SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'[dbo].[Organization]', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[Organization] (
        [OrganizationId] int IDENTITY(1,1) NOT NULL,
        [OrganizationName] nvarchar(150) NOT NULL,
        [AdviserUserId] int NULL,
        CONSTRAINT [PK_Organization] PRIMARY KEY ([OrganizationId]),
        CONSTRAINT [UQ_Organization_OrganizationName] UNIQUE ([OrganizationName]),
        CONSTRAINT [FK_Organization_Users_AdviserUserId]
            FOREIGN KEY ([AdviserUserId]) REFERENCES [dbo].[Users] ([UserId])
    );
END;

IF OBJECT_ID(N'[dbo].[OrganizationMembershipApproval]', N'U') IS NULL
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
        CONSTRAINT [FK_OrganizationMembershipApproval_Users_StudentUserId]
            FOREIGN KEY ([StudentUserId]) REFERENCES [dbo].[Users] ([UserId]),
        CONSTRAINT [FK_OrganizationMembershipApproval_Users_ReviewedByUserId]
            FOREIGN KEY ([ReviewedByUserId]) REFERENCES [dbo].[Users] ([UserId])
    );
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_OrganizationMembershipApproval_OrganizationId_StudentUserId_Status'
      AND object_id = OBJECT_ID(N'[dbo].[OrganizationMembershipApproval]')
)
    CREATE INDEX [IX_OrganizationMembershipApproval_OrganizationId_StudentUserId_Status]
        ON [dbo].[OrganizationMembershipApproval] ([OrganizationId], [StudentUserId], [Status]);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_OrganizationMembershipApproval_OrganizationId_StudentUserId'
      AND object_id = OBJECT_ID(N'[dbo].[OrganizationMembershipApproval]')
)
    CREATE UNIQUE INDEX [IX_OrganizationMembershipApproval_OrganizationId_StudentUserId]
        ON [dbo].[OrganizationMembershipApproval] ([OrganizationId], [StudentUserId])
        WHERE [Status] IN ('Pending', 'Active');

IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_OrganizationMembershipApproval_OrganizationId'
      AND object_id = OBJECT_ID(N'[dbo].[OrganizationMembershipApproval]')
)
    DROP INDEX [IX_OrganizationMembershipApproval_OrganizationId]
        ON [dbo].[OrganizationMembershipApproval];

CREATE UNIQUE INDEX [IX_OrganizationMembershipApproval_OrganizationId]
    ON [dbo].[OrganizationMembershipApproval] ([OrganizationId])
    WHERE [Status] = 'Active' AND [RequestedRole] IN ('Leader', 'President');

INSERT INTO [dbo].[Organization] ([OrganizationName])
SELECT names.[OrganizationName]
FROM (VALUES (N'PARSERS'), (N'Technocrats'), (N'The Equationers')) AS names ([OrganizationName])
WHERE NOT EXISTS (
    SELECT 1
    FROM [dbo].[Organization] AS existing
    WHERE LOWER(LTRIM(RTRIM(existing.[OrganizationName]))) = LOWER(names.[OrganizationName])
);

COMMIT TRANSACTION;
