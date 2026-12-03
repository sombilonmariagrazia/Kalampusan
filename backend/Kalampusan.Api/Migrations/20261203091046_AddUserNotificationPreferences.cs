using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserNotificationPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF COL_LENGTH(N'dbo.User', N'NotificationPreferencesJson') IS NULL ALTER TABLE dbo.[User] ADD NotificationPreferencesJson nvarchar(500) NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF COL_LENGTH(N'dbo.User', N'NotificationPreferencesJson') IS NOT NULL ALTER TABLE dbo.[User] DROP COLUMN NotificationPreferencesJson;");
        }
    }
}
