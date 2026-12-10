using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations;

public partial class AddDepositPaymentMethod : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("IF COL_LENGTH(N'dbo.Payment', N'PaymentMethod') IS NULL ALTER TABLE dbo.Payment ADD PaymentMethod nvarchar(20) NULL;");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("IF COL_LENGTH(N'dbo.Payment', N'PaymentMethod') IS NOT NULL ALTER TABLE dbo.Payment DROP COLUMN PaymentMethod;");
    }
}
