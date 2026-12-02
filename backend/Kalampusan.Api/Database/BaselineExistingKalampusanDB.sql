/*
   Mark the existing, manually-created KalampusanDB schema as represented by
   EF Core migration 20261202025033_InitialCreate.

   Run only after confirming the existing schema matches KalampusanDB_Final.sql
   and the current EF model. This does not create, alter, or delete application
   tables or rows; it only records the baseline in __EFMigrationsHistory.
*/
USE [KalampusanDB];
GO
SET XACT_ABORT ON;
GO

IF DB_NAME() <> N'KalampusanDB'
    THROW 52010, 'This baseline is only for KalampusanDB.', 1;
GO

DECLARE @RequiredTables TABLE (TableName sysname NOT NULL PRIMARY KEY);
INSERT INTO @RequiredTables (TableName) VALUES
    (N'Announcement'), (N'AuditLog'), (N'Booking'), (N'BookingSchedule'),
    (N'BookingStatusHistory'), (N'College'), (N'Equipment'),
    (N'EquipmentRequest'), (N'EquipmentRequestDetail'), (N'Facility'),
    (N'FacilityOperatingHours'), (N'Feedback'), (N'Maintenance'),
    (N'MaintenanceCategory'), (N'Notification'), (N'Organization'),
    (N'OrganizationMembership'), (N'Payment'), (N'Role'), (N'User'),
    (N'UserSession'), (N'UserToken');

IF EXISTS
(
    SELECT 1 FROM @RequiredTables AS expected
    WHERE OBJECT_ID(N'dbo.' + expected.TableName, N'U') IS NULL
)
    THROW 52011, 'Required KalampusanDB tables are missing. Do not baseline this database.', 1;

IF EXISTS
(
    SELECT 1
    FROM (VALUES
        (N'Booking', N'OrganizationDepartment'),
        (N'Booking', N'RequesterName'),
        (N'Booking', N'RequesterContactNumber'),
        (N'Booking', N'RequesterAddress'),
        (N'Booking', N'TotalFeeAmount'),
        (N'Booking', N'DepositRequiredAmount'),
        (N'BookingSchedule', N'FacilityId'),
        (N'Facility', N'Capacity'),
        (N'FacilityOperatingHours', N'OpeningTime'),
        (N'Payment', N'AmountDue'),
        (N'User', N'FullName'),
        (N'User', N'PasswordHash')
    ) AS expected(TableName, ColumnName)
    WHERE NOT EXISTS
    (
        SELECT 1 FROM sys.columns AS actual
        WHERE actual.object_id = OBJECT_ID(N'dbo.' + expected.TableName, N'U')
          AND actual.name = expected.ColumnName
    )
)
    THROW 52012, 'Required columns are missing. Review the current schema before baselining.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.__EFMigrationsHistory
        (
            MigrationId nvarchar(150) NOT NULL CONSTRAINT PK___EFMigrationsHistory PRIMARY KEY,
            ProductVersion nvarchar(32) NOT NULL
        );
    END;

    IF EXISTS
    (
        SELECT 1 FROM dbo.__EFMigrationsHistory
        WHERE MigrationId <> N'20261202025033_InitialCreate'
    )
        THROW 52013, 'EF migration history already contains a different migration. Review it before baselining.', 1;

    IF NOT EXISTS
    (
        SELECT 1 FROM dbo.__EFMigrationsHistory
        WHERE MigrationId = N'20261202025033_InitialCreate'
    )
    BEGIN
        INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
        VALUES (N'20261202025033_InitialCreate', N'8.0.22');
    END;

    COMMIT TRANSACTION;
    SELECT DB_NAME() AS DatabaseName, MigrationId, ProductVersion
    FROM dbo.__EFMigrationsHistory
    WHERE MigrationId = N'20261202025033_InitialCreate';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
