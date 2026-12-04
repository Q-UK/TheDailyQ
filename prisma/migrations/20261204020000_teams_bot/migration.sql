BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[User] ADD [teamsReminder] BIT NOT NULL CONSTRAINT [User_teamsReminder_df] DEFAULT 1;

-- CreateTable
CREATE TABLE [dbo].[TeamsConversation] (
    [aadObjectId] NVARCHAR(64) NOT NULL,
    [email] NVARCHAR(320),
    [conversationId] NVARCHAR(400) NOT NULL,
    [serviceUrl] NVARCHAR(400) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [TeamsConversation_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [TeamsConversation_pkey] PRIMARY KEY CLUSTERED ([aadObjectId])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [TeamsConversation_email_idx] ON [dbo].[TeamsConversation]([email]);

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
