/*
   Enables general facility feedback that is not tied to a booking.
   Also ensures the feedback photo metadata table exists.
   Safe to run more than once; existing feedback rows are preserved.
*/
USE [KalampusanDB];
GO

SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.Feedback', N'U') IS NULL
        THROW 52001, 'dbo.Feedback must exist before applying this script.', 1;

    IF COL_LENGTH(N'dbo.Feedback', N'BookingId') IS NULL
        THROW 52002, 'dbo.Feedback.BookingId was not found; check that the app is connected to the expected database.', 1;

    IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Feedback') AND name = N'IX_Feedback_UserId_BookingId_FeedbackType' AND (filter_definition IS NULL OR is_unique = 0))
        DROP INDEX IX_Feedback_UserId_BookingId_FeedbackType ON dbo.Feedback;

    IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'dbo.Feedback') AND name = N'UQ_Feedback_User_Booking_Type' AND type = N'UQ')
        ALTER TABLE dbo.Feedback DROP CONSTRAINT UQ_Feedback_User_Booking_Type;

    IF EXISTS
    (
        SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.Feedback')
          AND name = N'BookingId'
          AND is_nullable = 0
    )
        ALTER TABLE dbo.Feedback ALTER COLUMN BookingId int NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Feedback') AND name = N'IX_Feedback_UserId_BookingId_FeedbackType')
        CREATE UNIQUE INDEX IX_Feedback_UserId_BookingId_FeedbackType
            ON dbo.Feedback(UserId, BookingId, FeedbackType)
            WHERE BookingId IS NOT NULL;

    IF OBJECT_ID(N'dbo.FeedbackPhoto', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.FeedbackPhoto
        (
            FeedbackPhotoId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FeedbackPhoto PRIMARY KEY,
            FeedbackId int NOT NULL,
            PhotoPath nvarchar(500) NOT NULL,
            OriginalFileName nvarchar(255) NULL,
            ContentType nvarchar(100) NULL,
            DateUploaded datetime2(0) NOT NULL CONSTRAINT DF_FeedbackPhoto_DateUploaded DEFAULT (SYSUTCDATETIME()),
            CONSTRAINT FK_FeedbackPhoto_Feedback FOREIGN KEY (FeedbackId) REFERENCES dbo.Feedback(FeedbackId) ON DELETE CASCADE
        );
    END;

    IF NOT EXISTS
    (
        SELECT 1 FROM sys.indexes
        WHERE object_id = OBJECT_ID(N'dbo.FeedbackPhoto')
          AND name = N'IX_FeedbackPhoto_FeedbackId'
    )
        CREATE INDEX IX_FeedbackPhoto_FeedbackId ON dbo.FeedbackPhoto(FeedbackId);

    COMMIT TRANSACTION;
    SELECT DB_NAME() AS DatabaseName, N'Feedback records can be saved without a booking; photo metadata is ready.' AS Result;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
