/* Apply to an existing KalampusanDB before deploying the receipt upload API. */
IF DB_NAME() <> N'KalampusanDB'
    THROW 52022, 'This deposit receipt proof migration is only for KalampusanDB.', 1;

IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofPath') IS NULL
    ALTER TABLE dbo.Payment ADD ReceiptProofPath nvarchar(500) NULL;
IF COL_LENGTH(N'dbo.Payment', N'ReceiptProofContentType') IS NULL
    ALTER TABLE dbo.Payment ADD ReceiptProofContentType nvarchar(100) NULL;

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = N'20261208140000_AddDepositReceiptProof')
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES (N'20261208140000_AddDepositReceiptProof', N'8.0.22');
