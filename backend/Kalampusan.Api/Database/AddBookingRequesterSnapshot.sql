/*
   Add booking-specific requester details and department text to an existing
   KalampusanDB database. Safe to run more than once; no tables or rows are
   deleted. Backfills older bookings from the account profile where possible.
*/
USE [KalampusanDB];
GO
SET XACT_ABORT ON;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.Booking', N'U') IS NULL
    BEGIN
        ;THROW 51300, 'dbo.Booking was not found in KalampusanDB.', 1;
    END;

    IF COL_LENGTH(N'dbo.Booking', N'OrganizationDepartment') IS NULL
        ALTER TABLE dbo.Booking ADD OrganizationDepartment nvarchar(150) NULL;

    IF COL_LENGTH(N'dbo.Booking', N'RequesterName') IS NULL
        ALTER TABLE dbo.Booking ADD RequesterName nvarchar(150) NULL;

    IF COL_LENGTH(N'dbo.Booking', N'RequesterContactNumber') IS NULL
        ALTER TABLE dbo.Booking ADD RequesterContactNumber nvarchar(30) NULL;

    IF COL_LENGTH(N'dbo.Booking', N'RequesterAddress') IS NULL
        ALTER TABLE dbo.Booking ADD RequesterAddress nvarchar(255) NULL;

    /* Dynamic SQL is needed because SQL Server compiles a whole batch before
       executing the ALTER TABLE statements above. */
    EXEC sys.sp_executesql N'
        UPDATE booking
        SET RequesterName = COALESCE(NULLIF(LTRIM(RTRIM(booking.RequesterName)), N''''), account.FullName),
            RequesterContactNumber = COALESCE(NULLIF(LTRIM(RTRIM(booking.RequesterContactNumber)), N''''), NULLIF(account.ContactNumber, N''''), N''Not provided''),
            RequesterAddress = COALESCE(NULLIF(LTRIM(RTRIM(booking.RequesterAddress)), N''''), NULLIF(account.Address, N''''), N''Not provided'')
        FROM dbo.Booking AS booking
        JOIN dbo.[User] AS account ON account.UserId = booking.UserId;';

    DECLARE @HasMissingRequester bit = 0;
    EXEC sys.sp_executesql N'
        SELECT @HasMissing = CASE WHEN EXISTS (
            SELECT 1 FROM dbo.Booking
            WHERE RequesterName IS NULL OR RequesterContactNumber IS NULL OR RequesterAddress IS NULL
        ) THEN 1 ELSE 0 END;',
        N'@HasMissing bit OUTPUT', @HasMissing = @HasMissingRequester OUTPUT;

    IF @HasMissingRequester = 1
    BEGIN
        ;THROW 51301, 'Could not backfill every booking requester. Review the affected user records and rerun.', 1;
    END;

    EXEC sys.sp_executesql N'ALTER TABLE dbo.Booking ALTER COLUMN RequesterName nvarchar(150) NOT NULL;';
    EXEC sys.sp_executesql N'ALTER TABLE dbo.Booking ALTER COLUMN RequesterContactNumber nvarchar(30) NOT NULL;';
    EXEC sys.sp_executesql N'ALTER TABLE dbo.Booking ALTER COLUMN RequesterAddress nvarchar(255) NOT NULL;';

    COMMIT TRANSACTION;

    SELECT DB_NAME() AS DatabaseName, N'Booking requester fields are ready.' AS Result;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
