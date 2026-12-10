/* Apply once to an existing KalampusanDB before deploying the feedback-thread API. */
IF DB_NAME() <> N'KalampusanDB'
    THROW 52021, 'This feedback conversation migration is only for KalampusanDB.', 1;

IF OBJECT_ID(N'dbo.FeedbackMessage', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FeedbackMessage
    (
        FeedbackMessageId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_FeedbackMessage PRIMARY KEY,
        FeedbackId int NOT NULL,
        SenderUserId int NULL,
        SenderRole nvarchar(20) NOT NULL,
        Message nvarchar(4000) NOT NULL,
        SentAt datetime2 NOT NULL,
        CONSTRAINT FK_FeedbackMessage_Feedback FOREIGN KEY (FeedbackId) REFERENCES dbo.Feedback(FeedbackId) ON DELETE CASCADE,
        CONSTRAINT FK_FeedbackMessage_User FOREIGN KEY (SenderUserId) REFERENCES dbo.[User](UserId) ON DELETE SET NULL
    );
    CREATE INDEX IX_FeedbackMessage_FeedbackId_SentAt ON dbo.FeedbackMessage(FeedbackId, SentAt);
    CREATE INDEX IX_FeedbackMessage_SenderUserId ON dbo.FeedbackMessage(SenderUserId);
END;

INSERT INTO dbo.FeedbackMessage (FeedbackId, SenderUserId, SenderRole, Message, SentAt)
SELECT f.FeedbackId, f.RespondedByUserId, N'Admin', CONVERT(nvarchar(4000), f.AdminResponse), COALESCE(f.RespondedAt, f.DateSubmitted)
FROM dbo.Feedback AS f
WHERE NULLIF(LTRIM(RTRIM(f.AdminResponse)), N'') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.FeedbackMessage AS m WHERE m.FeedbackId = f.FeedbackId);

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Feedback_Status' AND parent_object_id = OBJECT_ID(N'dbo.Feedback'))
    ALTER TABLE dbo.Feedback DROP CONSTRAINT CK_Feedback_Status;
UPDATE dbo.Feedback SET FeedbackStatus = N'AwaitingUser'
WHERE FeedbackStatus = N'Reviewed' AND NULLIF(LTRIM(RTRIM(AdminResponse)), N'') IS NOT NULL;
ALTER TABLE dbo.Feedback ADD CONSTRAINT CK_Feedback_Status
    CHECK (FeedbackStatus IN (N'Visible', N'Hidden', N'Reviewed', N'AwaitingAdmin', N'AwaitingUser', N'Completed'));

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId = N'20261208130000_AddFeedbackConversation')
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES (N'20261208130000_AddFeedbackConversation', N'8.0.22');
