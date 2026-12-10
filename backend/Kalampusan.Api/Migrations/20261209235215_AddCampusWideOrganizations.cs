using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCampusWideOrganizations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Organization_CollegeId_OrganizationName",
                table: "Organization");

            migrationBuilder.AlterColumn<int>(
                name: "CollegeId",
                table: "Organization",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.CreateIndex(
                name: "IX_Organization_CollegeId_OrganizationName",
                table: "Organization",
                columns: new[] { "CollegeId", "OrganizationName" },
                unique: true,
                filter: "[CollegeId] IS NOT NULL");

        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM [Organization] WHERE [CollegeId] IS NULL) THROW 51000, 'Cannot revert CampusWideOrganizations while campus-wide organizations still exist. Assign each one to a college first.', 1;");

            migrationBuilder.DropIndex(
                name: "IX_Organization_CollegeId_OrganizationName",
                table: "Organization");

            migrationBuilder.AlterColumn<int>(
                name: "CollegeId",
                table: "Organization",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Organization_CollegeId_OrganizationName",
                table: "Organization",
                columns: new[] { "CollegeId", "OrganizationName" },
                unique: true);
        }
    }
}
