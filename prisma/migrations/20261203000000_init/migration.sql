BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'dbo') EXEC sp_executesql N'CREATE SCHEMA [dbo];';

-- CreateTable
CREATE TABLE [dbo].[User] (
    [id] NVARCHAR(64) NOT NULL,
    [email] NVARCHAR(320) NOT NULL,
    [displayName] NVARCHAR(200),
    [department] NVARCHAR(200),
    [hardMode] BIT NOT NULL CONSTRAINT [User_hardMode_df] DEFAULT 0,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [User_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [lastSeenAt] DATETIME2 NOT NULL CONSTRAINT [User_lastSeenAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [User_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[Puzzle] (
    [number] INT NOT NULL,
    [date] DATE NOT NULL,
    [answer] CHAR(5) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Puzzle_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Puzzle_pkey] PRIMARY KEY CLUSTERED ([number]),
    CONSTRAINT [Puzzle_date_key] UNIQUE NONCLUSTERED ([date])
);

-- CreateTable
CREATE TABLE [dbo].[AnswerOverride] (
    [date] DATE NOT NULL,
    [answer] CHAR(5) NOT NULL,
    [createdBy] NVARCHAR(320) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AnswerOverride_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AnswerOverride_pkey] PRIMARY KEY CLUSTERED ([date])
);

-- CreateTable
CREATE TABLE [dbo].[Game] (
    [id] INT NOT NULL IDENTITY(1,1),
    [userId] NVARCHAR(64) NOT NULL,
    [puzzleNumber] INT NOT NULL,
    [hardMode] BIT NOT NULL,
    [status] VARCHAR(10) NOT NULL CONSTRAINT [Game_status_df] DEFAULT 'playing',
    [guessCount] INT NOT NULL CONSTRAINT [Game_guessCount_df] DEFAULT 0,
    [startedAt] DATETIME2 NOT NULL CONSTRAINT [Game_startedAt_df] DEFAULT CURRENT_TIMESTAMP,
    [finishedAt] DATETIME2,
    CONSTRAINT [Game_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Game_userId_puzzleNumber_key] UNIQUE NONCLUSTERED ([userId],[puzzleNumber])
);

-- CreateTable
CREATE TABLE [dbo].[Guess] (
    [gameId] INT NOT NULL,
    [position] INT NOT NULL,
    [word] CHAR(5) NOT NULL,
    [colours] CHAR(5) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Guess_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Guess_pkey] PRIMARY KEY CLUSTERED ([gameId],[position])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Game_puzzleNumber_status_idx] ON [dbo].[Game]([puzzleNumber], [status]);

-- AddForeignKey
ALTER TABLE [dbo].[Game] ADD CONSTRAINT [Game_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Game] ADD CONSTRAINT [Game_puzzleNumber_fkey] FOREIGN KEY ([puzzleNumber]) REFERENCES [dbo].[Puzzle]([number]) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Guess] ADD CONSTRAINT [Guess_gameId_fkey] FOREIGN KEY ([gameId]) REFERENCES [dbo].[Game]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

