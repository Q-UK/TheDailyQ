BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[Rivalry] (
    [id] INT NOT NULL IDENTITY(1,1),
    [challengerId] NVARCHAR(64) NOT NULL,
    [opponentId] NVARCHAR(64) NOT NULL,
    [status] VARCHAR(10) NOT NULL CONSTRAINT [Rivalry_status_df] DEFAULT 'pending',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Rivalry_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [respondedAt] DATETIME2,
    [startPuzzle] INT,
    [endedAt] DATETIME2,
    [endPuzzle] INT,
    [endedBy] NVARCHAR(64),
    CONSTRAINT [Rivalry_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Rivalry_challengerId_status_idx] ON [dbo].[Rivalry]([challengerId], [status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Rivalry_opponentId_status_idx] ON [dbo].[Rivalry]([opponentId], [status]);

-- AddForeignKey
ALTER TABLE [dbo].[Rivalry] ADD CONSTRAINT [Rivalry_challengerId_fkey] FOREIGN KEY ([challengerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Rivalry] ADD CONSTRAINT [Rivalry_opponentId_fkey] FOREIGN KEY ([opponentId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
