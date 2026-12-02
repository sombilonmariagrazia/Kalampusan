using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddOperatorAccountType : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF EXISTS (
                    SELECT 1 FROM sys.check_constraints
                    WHERE name = N'CK_User_AccountType'
                      AND parent_object_id = OBJECT_ID(N'dbo.[User]')
                )
                    ALTER TABLE dbo.[User] DROP CONSTRAINT CK_User_AccountType;
                """);

            migrationBuilder.AddCheckConstraint(
                name: "CK_User_AccountType",
                table: "User",
                sql: "[AccountType] IN (N'Student', N'FacultyStaff', N'Outsider', N'Operator')");

            migrationBuilder.Sql("""
                UPDATE account
                SET AccountType = N'Operator'
                FROM dbo.[User] AS account
                INNER JOIN dbo.Role AS role ON role.RoleId = account.RoleId
                WHERE role.RoleName = N'Operator'
                  AND account.AccountType = N'FacultyStaff';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE account
                SET AccountType = N'FacultyStaff'
                FROM dbo.[User] AS account
                INNER JOIN dbo.Role AS role ON role.RoleId = account.RoleId
                WHERE role.RoleName = N'Operator'
                  AND account.AccountType = N'Operator';
                """);

            migrationBuilder.DropCheckConstraint(
                name: "CK_User_AccountType",
                table: "User");

            migrationBuilder.AddCheckConstraint(
                name: "CK_User_AccountType",
                table: "User",
                sql: "[AccountType] IN (N'Student', N'FacultyStaff', N'Outsider')");
        }
    }
}
