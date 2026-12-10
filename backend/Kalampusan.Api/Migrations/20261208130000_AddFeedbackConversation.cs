using Kalampusan.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations;

[DbContext(typeof(KalampusanDbContext))]
[Migration("20261208130000_AddFeedbackConversation")]
public partial class AddFeedbackConversation : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "FeedbackMessage",
            columns: table => new
            {
                FeedbackMessageId = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                FeedbackId = table.Column<int>(type: "int", nullable: false),
                SenderUserId = table.Column<int>(type: "int", nullable: true),
                SenderRole = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Message = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_FeedbackMessage", x => x.FeedbackMessageId);
                table.ForeignKey("FK_FeedbackMessage_Feedback_FeedbackId", x => x.FeedbackId, "Feedback", "FeedbackId", onDelete: ReferentialAction.Cascade);
                table.ForeignKey("FK_FeedbackMessage_User_SenderUserId", x => x.SenderUserId, "User", "UserId", onDelete: ReferentialAction.SetNull);
            });
        migrationBuilder.CreateIndex("IX_FeedbackMessage_FeedbackId_SentAt", "FeedbackMessage", new[] { "FeedbackId", "SentAt" });
        migrationBuilder.CreateIndex("IX_FeedbackMessage_SenderUserId", "FeedbackMessage", "SenderUserId");
        migrationBuilder.Sql("""
            INSERT INTO dbo.FeedbackMessage (FeedbackId, SenderUserId, SenderRole, Message, SentAt)
            SELECT f.FeedbackId, f.RespondedByUserId, N'Admin', CONVERT(nvarchar(4000), f.AdminResponse), COALESCE(f.RespondedAt, f.DateSubmitted)
            FROM dbo.Feedback AS f
            WHERE NULLIF(LTRIM(RTRIM(f.AdminResponse)), N'') IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM dbo.FeedbackMessage AS m WHERE m.FeedbackId = f.FeedbackId);
            IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Feedback_Status' AND parent_object_id = OBJECT_ID(N'dbo.Feedback'))
                ALTER TABLE dbo.Feedback DROP CONSTRAINT CK_Feedback_Status;
            UPDATE dbo.Feedback SET FeedbackStatus = N'AwaitingUser'
            WHERE FeedbackStatus = N'Reviewed' AND NULLIF(LTRIM(RTRIM(AdminResponse)), N'') IS NOT NULL;
            ALTER TABLE dbo.Feedback ADD CONSTRAINT CK_Feedback_Status CHECK (FeedbackStatus IN (N'Visible', N'Hidden', N'Reviewed', N'AwaitingAdmin', N'AwaitingUser', N'Completed'));
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE dbo.Feedback SET FeedbackStatus = CASE WHEN FeedbackStatus = N'Completed' THEN N'Reviewed' ELSE N'Visible' END
            WHERE FeedbackStatus IN (N'AwaitingAdmin', N'AwaitingUser', N'Completed');
            IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Feedback_Status' AND parent_object_id = OBJECT_ID(N'dbo.Feedback'))
                ALTER TABLE dbo.Feedback DROP CONSTRAINT CK_Feedback_Status;
            IF COL_LENGTH(N'dbo.Feedback', N'FeedbackStatus') IS NOT NULL
                ALTER TABLE dbo.Feedback ADD CONSTRAINT CK_Feedback_Status CHECK (FeedbackStatus IN (N'Visible', N'Hidden', N'Reviewed'));
            """);
        migrationBuilder.DropTable("FeedbackMessage");
    }
}
