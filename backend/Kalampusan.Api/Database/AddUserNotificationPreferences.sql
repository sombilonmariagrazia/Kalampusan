/* Run once in SSMS against KalampusanDB to store notification preferences in SQL. */
IF COL_LENGTH(N'dbo.User', N'NotificationPreferencesJson') IS NULL
    ALTER TABLE dbo.[User] ADD NotificationPreferencesJson nvarchar(500) NULL;
