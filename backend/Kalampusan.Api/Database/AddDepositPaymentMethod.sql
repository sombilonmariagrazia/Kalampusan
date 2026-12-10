/* Apply to an existing KalampusanDB before deploying the payment method UI. */
IF DB_NAME() <> N'KalampusanDB'
    THROW 52023, 'This deposit payment method migration is only for KalampusanDB.', 1;

IF COL_LENGTH(N'dbo.Payment', N'PaymentMethod') IS NULL
    ALTER TABLE dbo.Payment ADD PaymentMethod nvarchar(20) NULL;

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = N'20261210100000_AddDepositPaymentMethod')
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES (N'20261210100000_AddDepositPaymentMethod', N'8.0.22');
