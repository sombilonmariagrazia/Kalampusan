/* Run once in SSMS against KalampusanDB to enable private profile-photo storage. */
USE [KalampusanDB];
GO

IF COL_LENGTH(N'dbo.User', N'ProfilePhotoPath') IS NULL
    ALTER TABLE dbo.[User] ADD ProfilePhotoPath nvarchar(255) NULL;

GO
