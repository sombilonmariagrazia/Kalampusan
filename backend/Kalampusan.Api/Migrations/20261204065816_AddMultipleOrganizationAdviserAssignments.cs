using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMultipleOrganizationAdviserAssignments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "OrganizationAdviserAssignment",
                columns: table => new
                {
                    OrganizationAdviserAssignmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    OrganizationId = table.Column<int>(type: "int", nullable: false),
                    AdviserUserId = table.Column<int>(type: "int", nullable: false),
                    AssignedByUserId = table.Column<int>(type: "int", nullable: true),
                    AssignedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OrganizationAdviserAssignment", x => x.OrganizationAdviserAssignmentId);
                    table.ForeignKey(
                        name: "FK_OrganizationAdviserAssignment_Organization_OrganizationId",
                        column: x => x.OrganizationId,
                        principalTable: "Organization",
                        principalColumn: "OrganizationId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_OrganizationAdviserAssignment_User_AdviserUserId",
                        column: x => x.AdviserUserId,
                        principalTable: "User",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_OrganizationAdviserAssignment_User_AssignedByUserId",
                        column: x => x.AssignedByUserId,
                        principalTable: "User",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_OrganizationAdviserAssignment_AdviserUserId",
                table: "OrganizationAdviserAssignment",
                column: "AdviserUserId");

            migrationBuilder.CreateIndex(
                name: "IX_OrganizationAdviserAssignment_AssignedByUserId",
                table: "OrganizationAdviserAssignment",
                column: "AssignedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_OrganizationAdviserAssignment_OrganizationId_AdviserUserId",
                table: "OrganizationAdviserAssignment",
                columns: new[] { "OrganizationId", "AdviserUserId" },
                unique: true);

            migrationBuilder.Sql("""
                INSERT INTO dbo.OrganizationAdviserAssignment (OrganizationId, AdviserUserId, AssignedByUserId, AssignedAtUtc)
                SELECT organization.OrganizationId, organization.AdviserUserId, NULL, SYSUTCDATETIME()
                FROM dbo.Organization AS organization
                INNER JOIN dbo.[User] AS adviser ON adviser.UserId = organization.AdviserUserId
                INNER JOIN dbo.[Role] AS role ON role.RoleId = adviser.RoleId
                WHERE organization.AdviserUserId IS NOT NULL
                    AND adviser.AccountType = N'FacultyStaff'
                    AND adviser.AccountStatus = N'Active'
                    AND role.RoleName = N'Member'
                    AND NOT EXISTS (
                        SELECT 1 FROM dbo.OrganizationAdviserAssignment AS existing
                        WHERE existing.OrganizationId = organization.OrganizationId
                            AND existing.AdviserUserId = organization.AdviserUserId);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "OrganizationAdviserAssignment");
        }
    }
}
