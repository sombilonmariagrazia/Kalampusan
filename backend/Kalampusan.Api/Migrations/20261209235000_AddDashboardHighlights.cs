using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddDashboardHighlights : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.DashboardHighlight', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DashboardHighlight
    (
        DashboardHighlightId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_DashboardHighlight PRIMARY KEY,
        CreatedByUserId int NOT NULL,
        Title nvarchar(160) NOT NULL,
        Description nvarchar(500) NOT NULL,
        AltText nvarchar(250) NOT NULL,
        TargetAudience nvarchar(30) NOT NULL,
        ImagePath nvarchar(500) NOT NULL,
        ContentType nvarchar(50) NOT NULL,
        SeedKey nvarchar(50) NULL,
        DisplayOrder int NOT NULL,
        StartsAtUtc datetime2 NULL,
        ExpiresAtUtc datetime2 NULL,
        IsActive bit NOT NULL,
        CreatedAtUtc datetime2 NOT NULL CONSTRAINT DF_DashboardHighlight_CreatedAtUtc DEFAULT (SYSUTCDATETIME()),
        UpdatedAtUtc datetime2 NOT NULL CONSTRAINT DF_DashboardHighlight_UpdatedAtUtc DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_DashboardHighlight_TargetAudience CHECK (TargetAudience IN (N'All', N'Student', N'FacultyStaff', N'Outsider')),
        CONSTRAINT FK_DashboardHighlight_User_CreatedByUserId FOREIGN KEY (CreatedByUserId) REFERENCES dbo.[User](UserId)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DashboardHighlight') AND name = N'IX_DashboardHighlight_CreatedByUserId')
    CREATE INDEX IX_DashboardHighlight_CreatedByUserId ON dbo.DashboardHighlight(CreatedByUserId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DashboardHighlight') AND name = N'IX_DashboardHighlight_IsActive_TargetAudience_DisplayOrder')
    CREATE INDEX IX_DashboardHighlight_IsActive_TargetAudience_DisplayOrder ON dbo.DashboardHighlight(IsActive, TargetAudience, DisplayOrder);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DashboardHighlight') AND name IN (N'IX_DashboardHighlight_SeedKey', N'UX_DashboardHighlight_SeedKey'))
    CREATE UNIQUE INDEX IX_DashboardHighlight_SeedKey ON dbo.DashboardHighlight(SeedKey) WHERE SeedKey IS NOT NULL;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // This table may have existed before EF began tracking migrations.
            // Keep it on rollback to avoid deleting dashboard content/data.
        }
    }
}
