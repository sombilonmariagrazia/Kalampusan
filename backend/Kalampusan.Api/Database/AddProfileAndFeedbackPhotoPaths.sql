*
   Adds database references for profile pictures and feedback photos.
   The application must upload and serve the actual image files; store only
   relative web paths here, for example /uploads/profiles/42.jpg.
   Safe to run again on KalampusanDB.
*/
USE [KalampusanDB];
GO

SET XACT_ABORT ON;
GO

BEGIN TRY/
    BEGIN TRANSACTION;

    IF COL_LENGTH(N'dbo.User', N'ProfilePicturePath') IS NULL
    BEGIN
        ALTER TABLE dbo.[User]
            ADD ProfilePicturePath nvarchar(500) NULL;
    END;

    IF OBJECT_ID(N'dbo.FeedbackPhoto', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.FeedbackPhoto
        (
            FeedbackPhotoId int IDENTITY(1,1) NOT NULL
                CONSTRAINT PK_FeedbackPhoto PRIMARY KEY,
            FeedbackId int NOT NULL,
            PhotoPath nvarchar(500) NOT NULL,
            OriginalFileName nvarchar(255) NULL,
            ContentType nvarchar(100) NULL,
            DateUploaded datetime2(0) NOT NULL
                CONSTRAINT DF_FeedbackPhoto_DateUploaded DEFAULT (SYSUTCDATETIME()),
            CONSTRAINT FK_FeedbackPhoto_Feedback
                FOREIGN KEY (FeedbackId) REFERENCES dbo.Feedback(FeedbackId)
                ON DELETE CASCADE
        );
    END;

    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID(N'dbo.FeedbackPhoto')
          AND name = N'IX_FeedbackPhoto_FeedbackId'
    )
    BEGIN
        CREATE INDEX IX_FeedbackPhoto_FeedbackId
            ON dbo.FeedbackPhoto(FeedbackId);
    END;

    COMMIT TRANSACTION;

    SELECT DB_NAME() AS DatabaseName,
           N'Profile picture path and feedback photo table are ready.' AS Result;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
