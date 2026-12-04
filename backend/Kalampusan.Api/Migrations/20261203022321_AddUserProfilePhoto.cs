using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserProfilePhoto : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Some installations already have this column from the published SQL schema.
            migrationBuilder.Sql("IF COL_LENGTH(N'dbo.User', N'ProfilePhotoPath') IS NULL ALTER TABLE dbo.[User] ADD ProfilePhotoPath nvarchar(255) NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Keep the column: it may have existed before this migration was recorded.
        }
    }
}
