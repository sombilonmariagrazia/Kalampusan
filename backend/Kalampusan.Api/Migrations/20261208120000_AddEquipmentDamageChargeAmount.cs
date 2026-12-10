using Kalampusan.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations;

[DbContext(typeof(KalampusanDbContext))]
[Migration("20261208120000_AddEquipmentDamageChargeAmount")]
public partial class AddEquipmentDamageChargeAmount : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<decimal>(
            name: "DamageChargeAmount",
            table: "EquipmentRequestDetail",
            type: "decimal(12,2)",
            precision: 12,
            scale: 2,
            nullable: false,
            defaultValue: 0m);
        migrationBuilder.AddCheckConstraint(
            name: "CK_EquipmentRequestDetail_DamageChargeAmount",
            table: "EquipmentRequestDetail",
            sql: "DamageChargeAmount >= 0");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropCheckConstraint(
            name: "CK_EquipmentRequestDetail_DamageChargeAmount",
            table: "EquipmentRequestDetail");
        migrationBuilder.DropColumn(
            name: "DamageChargeAmount",
            table: "EquipmentRequestDetail");
    }
}
