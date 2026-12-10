using Kalampusan.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations;

[DbContext(typeof(KalampusanDbContext))]
[Migration("20261208140000_AddDepositReceiptProof")]
public partial class AddDepositReceiptProof : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofPath') IS NULL ALTER TABLE dbo.Payment ADD ReceiptProofPath nvarchar(500) NULL; IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofContentType') IS NULL ALTER TABLE dbo.Payment ADD ReceiptProofContentType nvarchar(100) NULL;");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofContentType') IS NOT NULL ALTER TABLE dbo.Payment DROP COLUMN ReceiptProofContentType; IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofPath') IS NOT NULL ALTER TABLE dbo.Payment DROP COLUMN ReceiptProofPath;");
    }
}
