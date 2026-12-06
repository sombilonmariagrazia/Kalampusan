using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMaintenanceChecklist : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MaintenanceChecklistItem",
                columns: table => new
                {
                    MaintenanceChecklistItemId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    MaintenanceId = table.Column<int>(type: "int", nullable: false),
                    ItemText = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    IsCompleted = table.Column<bool>(type: "bit", nullable: false),
                    CompletedByUserId = table.Column<int>(type: "int", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaintenanceChecklistItem", x => x.MaintenanceChecklistItemId);
                    table.ForeignKey(
                        name: "FK_MaintenanceChecklistItem_Maintenance_MaintenanceId",
                        column: x => x.MaintenanceId,
                        principalTable: "Maintenance",
                        principalColumn: "MaintenanceId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MaintenanceChecklistItem_User_CompletedByUserId",
                        column: x => x.CompletedByUserId,
                        principalTable: "User",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceChecklistItem_CompletedByUserId",
                table: "MaintenanceChecklistItem",
                column: "CompletedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceChecklistItem_MaintenanceId_SortOrder",
                table: "MaintenanceChecklistItem",
                columns: new[] { "MaintenanceId", "SortOrder" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MaintenanceChecklistItem");
        }
    }
}
