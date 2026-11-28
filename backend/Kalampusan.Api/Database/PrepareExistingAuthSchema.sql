/* Run once in SSMS against KalampusanGymBookingDB after backing up the database.
   This only adds the two fields required by the current authentication API and
   inserts any missing built-in roles. It does not drop or recreate tables. */
USE [KalampusanGymBookingDB];
GO

IF COL_LENGTH('dbo.User', 'TermsAcceptedAt') IS NULL
    ALTER TABLE dbo.[User] ADD TermsAcceptedAt DATETIME2 NULL;
GO

IF COL_LENGTH('dbo.UserToken', 'FailedAttempts') IS NULL
    ALTER TABLE dbo.UserToken ADD FailedAttempts INT NOT NULL
        CONSTRAINT DF_UserToken_FailedAttempts DEFAULT (0) WITH VALUES;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Role WHERE RoleName = N'Member')
    INSERT INTO dbo.Role (RoleName, Description) VALUES (N'Member', N'Campus user account');
IF NOT EXISTS (SELECT 1 FROM dbo.Role WHERE RoleName = N'Operator')
    INSERT INTO dbo.Role (RoleName, Description) VALUES (N'Operator', N'Facility operations account');
IF NOT EXISTS (SELECT 1 FROM dbo.Role WHERE RoleName = N'Admin')
    INSERT INTO dbo.Role (RoleName, Description) VALUES (N'Admin', N'System administrator account');
GO
