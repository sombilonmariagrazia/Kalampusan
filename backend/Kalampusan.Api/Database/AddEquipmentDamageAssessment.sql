/* Run in SSMS with KalampusanDB selected. Safe to run again. */
USE [KalampusanDB];
GO

IF COL_LENGTH(N'dbo.EquipmentRequestDetail', N'DamageChargeAmount') IS NULL
BEGIN
    ALTER TABLE dbo.EquipmentRequestDetail
        ADD DamageChargeAmount decimal(12,2) NOT NULL
            CONSTRAINT DF_EquipmentRequestDetail_DamageChargeAmount DEFAULT (0);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = N'CK_EquipmentRequestDetail_DamageChargeAmount'
      AND parent_object_id = OBJECT_ID(N'dbo.EquipmentRequestDetail')
)
BEGIN
    ALTER TABLE dbo.EquipmentRequestDetail
        ADD CONSTRAINT CK_EquipmentRequestDetail_DamageChargeAmount
            CHECK (DamageChargeAmount >= 0);
END;
GO
