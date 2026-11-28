/*
   Adds one canonical full-name field to the existing user table.
   Existing FirstName/LastName fields stay in place for compatibility.
   Run in SSMS against the same database used by the API.
*/
USE [KalampusanGymBookingDB];
GO

IF OBJECT_ID(N'dbo.User', N'U') IS NULL
    THROW 51100, 'dbo.User was not found. Check the selected database before applying this script.', 1;
IF COL_LENGTH(N'dbo.User', N'FirstName') IS NULL OR COL_LENGTH(N'dbo.User', N'LastName') IS NULL
    THROW 51101, 'Expected dbo.User.FirstName and dbo.User.LastName columns were not found.', 1;
GO

IF COL_LENGTH(N'dbo.User', N'FullName') IS NULL
    ALTER TABLE dbo.[User] ADD FullName NVARCHAR(100) NULL;
GO

UPDATE dbo.[User]
SET FullName = LTRIM(RTRIM(CONCAT(FirstName, N' ', LastName)))
WHERE FullName IS NULL;
GO
