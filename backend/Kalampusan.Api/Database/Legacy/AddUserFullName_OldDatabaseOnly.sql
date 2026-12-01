/*
   Normalize dbo.User to one name column: FullName.

   Existing nonblank FullName values are preserved exactly. Only rows whose
   FullName is blank are populated from the legacy FirstName + LastName fields,
   in their stored order. No name parsing is performed, so compound given names
   remain intact.

   This removes the legacy FirstName and LastName columns. Run in SSMS against
   the same database used by the API, after backing up the database.
*/
USE [KalampusanGymBookingDB];
GO

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.User', N'U') IS NULL
        THROW 51100, 'dbo.User was not found. Check the selected database before applying this script.', 1;

    IF COL_LENGTH(N'dbo.User', N'FullName') IS NULL
        ALTER TABLE dbo.[User] ADD FullName NVARCHAR(100) NULL;

    IF COL_LENGTH(N'dbo.User', N'FirstName') IS NOT NULL
       AND COL_LENGTH(N'dbo.User', N'LastName') IS NOT NULL
    BEGIN
        EXEC sys.sp_executesql N'
            UPDATE dbo.[User]
            SET FullName = NULLIF(LTRIM(RTRIM(CONCAT(
                NULLIF(LTRIM(RTRIM(FirstName)), N''''),
                CASE WHEN NULLIF(LTRIM(RTRIM(FirstName)), N'''') IS NOT NULL
                       AND NULLIF(LTRIM(RTRIM(LastName)), N'''') IS NOT NULL
                     THEN N'' '' ELSE N'''' END,
                NULLIF(LTRIM(RTRIM(LastName)), N'''')
            ))), N'''')
            WHERE NULLIF(LTRIM(RTRIM(FullName)), N'''') IS NULL;';
    END;

    IF EXISTS (
        SELECT 1
        FROM dbo.[User]
        WHERE NULLIF(LTRIM(RTRIM(FullName)), N'') IS NULL
    )
        THROW 51101, 'Some user rows have no full name. The migration was rolled back; review those rows first.', 1;

    IF EXISTS (SELECT 1 FROM dbo.[User] WHERE LEN(FullName) > 100)
        THROW 51102, 'A FullName exceeds the application limit of 100 characters. The migration was rolled back.', 1;

    IF EXISTS (
        SELECT 1
        FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.User')
          AND name = N'FullName'
          AND is_nullable = 1
    )
        ALTER TABLE dbo.[User] ALTER COLUMN FullName NVARCHAR(100) NOT NULL;

    DECLARE @dropDefaults nvarchar(max) = N'';
    SELECT @dropDefaults += N'ALTER TABLE dbo.[User] DROP CONSTRAINT ' + QUOTENAME(dc.name) + N';' + CHAR(10)
    FROM sys.default_constraints AS dc
    INNER JOIN sys.columns AS c
        ON c.object_id = dc.parent_object_id
       AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID(N'dbo.User')
      AND c.name IN (N'FirstName', N'LastName');

    IF @dropDefaults <> N''
        EXEC sys.sp_executesql @dropDefaults;

    IF COL_LENGTH(N'dbo.User', N'FirstName') IS NOT NULL
        ALTER TABLE dbo.[User] DROP COLUMN FirstName;
    IF COL_LENGTH(N'dbo.User', N'LastName') IS NOT NULL
        ALTER TABLE dbo.[User] DROP COLUMN LastName;

    COMMIT TRANSACTION;
    SELECT N'dbo.User now uses FullName only.' AS Result;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
