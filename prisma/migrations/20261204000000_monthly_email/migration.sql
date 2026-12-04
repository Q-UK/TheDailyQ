BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[User] ADD [monthlyEmail] BIT NOT NULL CONSTRAINT [User_monthlyEmail_df] DEFAULT 1;

-- CreateTable
CREATE TABLE [dbo].[MonthlyEmail] (
    [month] CHAR(7) NOT NULL,
    [userId] NVARCHAR(64) NOT NULL,
    [sentAt] DATETIME2 NOT NULL CONSTRAINT [MonthlyEmail_sentAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [MonthlyEmail_pkey] PRIMARY KEY CLUSTERED ([month],[userId])
);

-- AddForeignKey
ALTER TABLE [dbo].[MonthlyEmail] ADD CONSTRAINT [MonthlyEmail_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE CASCADE;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
