# QWordle

A daily five-letter word game for Qualco UK staff, in the style of Wordle. Players sign in with their Entra ID (Microsoft) accounts, play one puzzle each weekday, and compete on leaderboards.

## Stack
- **Frontend**: React + TypeScript + Vite, Tailwind CSS (light and dark mode)
- **API**: Azure Functions (Node/TypeScript), managed by Azure Static Web Apps
- **Auth**: SWA built-in auth with a custom Entra ID provider, single-tenant (SWA Standard tier)
- **Database**: Azure SQL via Prisma. Production is provisioned **Basic** (always on); dev and beta are serverless on the free offer (they auto-pause)
- **Infra**: Bicep in `/infra`, deployed by GitHub Actions
- **Environments**: production (**https://dailyq.qualco.co.uk**, a custom domain on the SWA set by the `CUSTOM_DOMAIN` repository variable; the default azurestaticapps.net hostname still works), per-PR SWA preview sites (dev database), and a **beta** site for invited testers (named SWA environment `beta`, own `wordle-beta` database, seed `beta-not-secret`, test clock `TEST_DAY_OFFSET=14`), redeployed from main after each production deploy. Its redirect URI is added by hand like the others. After launch, set the beta offset to 0 (or remove the job).
- **Monitoring**: Application Insights, shown in Grafana; alerts via incident.io
- **Tests**: Vitest (engine, API, leaderboard logic) + Playwright end-to-end, run on every PR. E2E runs against the local stack (SWA emulator); tests sign in with the `signIn` helper in `e2e/tests/auth.ts`, which sets the emulator's auth cookie. Real Entra sign-in is not covered by e2e

## Brand (Qualco digital style guide)
- Colours: A `#ebeaed` light grey, B `#ababab` grey, C `#92a1bc` slate, D `#41aee0` sky, **E `#2f5f9a` Qualco blue (primary)**, hover `#25548f`, F `#89cca1` green, G `#f68f38` orange, H `#ef423d` red, I `#ae1f6d` magenta. Body text `#666666`.
- Fonts: headings GothamRounded Medium (licensed, so we use self-hosted Nunito as the stand-in); body Arial. Buttons: blue E with white bold Arial.
- Tiles: correct = green F, present = orange G (the palette has no yellow), absent = grey/slate. High-contrast setting: correct = blue E, present = orange G. Tile text is dark for contrast on the light brand colours.

## Repo layout
```
/apps/web         React front end
/api              Azure Functions
/packages/engine  scoring, hard mode, weekday schedule (pure TypeScript, no I/O)
/prisma           schema + migrations
/infra            Bicep templates
/e2e              Playwright tests
/teams            Teams app package (manifest, icons, build.py)
/.github/workflows
```

## Game rules
- 5-letter words, 6 guesses, green/yellow/grey feedback, optional hard mode.
- **UK spelling only**, for both the answers list and the allowed-guesses list. Use our own word lists, not NYT's.
- **Puzzle days = weekdays that aren't England & Wales bank holidays or in the Christmas break (25 Dec to 3 Jan inclusive, every year; `CHRISTMAS_BREAK` in the engine's calendar).** Puzzle #1 is **Monday 14 December 2026** (launch day); the number counts puzzle days since then. The puzzle rolls over at midnight Europe/London. Weekends, bank holidays and the Christmas break don't break streaks. Bank holidays are a hard-coded list in the engine (no I/O); a test fails when it is about to run out.
- Daily word = answers list shuffled once with a secret seed, indexed by puzzle number. An admin table can override the word for a given date.
- The repo is public, so the word lists are public. The answers list stays a normal size (~2,000 common words); secrecy comes from the seed, not the list.
- The seed is set by hand as the `DAILY_SEED` app setting on the Static Web App (never in GitHub or Bicep). Previews use a separate, non-secret dev seed. Bicep must merge app settings, not replace them, so it doesn't wipe the seed.
- Scoring handles repeated letters in two passes: first mark exact matches and count the leftover answer letters, then mark yellows only while unmatched copies remain.

## Competition
- Points per day: 6 for solving in 1 guess down to 1 for 6; 0 for a loss or a missed puzzle day.
- Streaks: **play streak** (consecutive puzzle days played, win or lose) and **win streak** (consecutive puzzle days won). Missing a puzzle day resets both; a loss resets only the win streak.
- Leaderboards: day, week, month, all-time.
- Leaderboard periods (London time): day = today's puzzle (or the last one on days off), week = Monday–Sunday, month = calendar month, all = since launch. Ranked by total points; equal points share a rank. Only finished games count; other players' IDs and emails are never sent to the client.
- Department leagues: **average points per player**, counting only players who played. Department comes from Graph `/me?$select=department`, refreshed at sign-in.
- Achievements/badges (e.g. streaks, solved in 2) and a monthly winner kept in a winners table.
- **Rivals**: ongoing head-to-head between two players; one invites, the other must accept (or decline; the inviter can cancel; either can end it). Counting starts with the puzzle on the day it's accepted (the next one on a day off). Each puzzle day the higher score wins the day; days neither played are skipped; today counts once both have finished. Up to 10 open rivalries and invites each. Players are found by name search and invited by an opaque HMAC handle, so user IDs never reach the client.
- Colleagues' emoji grids for today are visible only after you finish today's game.

## Security rules (must not be broken)
- The answer is never sent to the client until the game is won or lost. All guesses are validated and scored server-side.
- User identity comes only from the SWA `x-ms-client-principal` header, never from the request body.
- One game per user per puzzle: unique key on `(userId, puzzleNumber)`. Games are locked after a win or six guesses.
- The server records start and finish times.

## API
- `GET /api/today`: puzzle number + the user's progress so far
- `POST /api/guess`: validate (word list, hard mode), score, save, return colours; reveal the answer only at game end
- `GET /api/stats`: streak, win %, guess distribution
- `GET /api/leaderboard?range=day|week|month|all&scope=company|department`

## Build phases
Launch moved to **Monday 14 December 2026**, so scope is split:

1. **Foundation**: done.
2. **Game engine**: done.
3. **UI**: done.
4. **Launch (14 Dec)**: company leaderboards (day/week/month/all), basic App Insights alert, e2e for the main game flow ← **current**
5. **After launch (January 2027)**: department leagues, badges, monthly winner, colleagues' grids, Grafana/incident.io, Teams tab (likely needs MSAL for silent SSO)

## Notes
- **Word lists** are generated into `api/src/words` by `scripts/wordlists` (SCOWL, British -ise). Edit the exclude files and rebuild; never hand-edit the generated files. The web app must never import them.
- **Game logic** lives in `api/src/game/service.ts` against the `GameStore` interface: `PrismaStore` in Azure, `MemoryStore` in tests. Stored puzzle answers (`Puzzle` table) win over the seed, so history never changes.
- **API settings**: `DATABASE_URL` (`sqlserver://host:1433;database=…;user=…;password={…};encrypt=true`) and `DAILY_SEED`. The Prisma client is generated into `api/src/generated` on `npm install` (gitignored).
- **Migrations** live in `prisma/migrations` and are applied by the App workflow before each deploy (prod DB on main, dev DB on PRs). Create new ones with `prisma migrate diff`, or `prisma migrate dev` against a local SQL Server.
- **Scheduled jobs**: SWA managed functions can't run on a timer, so two Logic Apps (`qukwordle-reminder` 12:00, `qukwordle-monthly-email` 09:00, weekdays, London time) POST to `/api/jobs/*` with the `x-jobs-key` header (`JOBS_KEY`). `/api/jobs/*` is the only anonymous API route; the key is checked in `api/src/functions/jobs.ts`. The reminder is sent by the **Daily Q Teams bot** as a personal Adaptive Card (with their streak and yesterday's word, never today's) to each person who has the Teams app, has reminders on (Settings, or reply stop/start to the bot), played in the last 30 days and hasn't started today's puzzle. The monthly email goes out via SendGrid (`SENDGRID_API_KEY`, `MAIL_FROM`) on the first puzzle day of each month, for the month before, to players who played and haven't turned it off in Settings; the `MonthlyEmail` table stops double sends. Preview the email with `GET /api/jobs/monthly-report/preview?month=YYYY-MM[&user=id]`. These settings come from GitHub secrets through Bicep; without `JOBS_KEY` no Logic Apps are deployed.
- **Teams bot**: Azure Bot `qukwordle-bot` (F0, single tenant, Teams channel) calls `/api/bot/messages`, which is anonymous at the SWA and checks the Bot Framework token in `api/src/bot/connector.ts`. Its Entra app registration is made by hand; `BOT_APP_ID`/`BOT_APP_SECRET` are GitHub secrets (no bot is deployed without them). The bot can only message people who have the app installed: build the package with `python3 teams/build.py <BOT_APP_ID>`, upload it to the org catalogue, and install it for users with a Teams setup policy. Chats are saved in `TeamsConversation` on install and deleted on uninstall or a 403/404 from Teams.
- **Player names**: everywhere shows the Entra display name. It comes from the sign-in token's name claims; if there are none, the API looks it up in Graph (`/users`, app-only with the sign-in app's `AAD_CLIENT_ID`/`AAD_CLIENT_SECRET`, which needs the **User.Read.All** application permission with admin consent, granted by hand). The last resort is a guess from the email ("james.fraser@" → "James Fraser"). `POST /api/jobs/refresh-names` fills in names for players saved without one.
- **Hidden players** (admin/test accounts): set `User.hidden = 1` by hand in SQL. They can still play but are left off leaderboards, other players' recaps, the reminder's top 3, rival search and the monthly report (and get no monthly email).
- **Alerts**: a log alert on API 5xx (more than 3 in 15 minutes) goes to the `qukwordle-alerts` action group; its email comes from the `ALERT_EMAIL` GitHub secret.
- The mssql adapter reads URL timeouts in **milliseconds**, the Prisma CLI in seconds. Keep seconds in `DATABASE_URL`; `api/src/lib/db.ts` converts them.
- Serverless SQL (dev, beta) auto-pauses and can add about a minute to the first request after idle. Production is Basic tier so it never sleeps; don't move it back to the free offer (its 100,000 vCore-seconds a month run out with normal daytime play).
- The app's name is **QWordle** (renamed from The Daily Q on 11 Dec 2026; the owner accepted the "Wordle" trademark risk for this internal game). Its logo is the Q tile with a green tile for a tail: `apps/web/src/components/Logo.tsx`, `apps/web/public/favicon.svg` and the Teams icons share the artwork. Never use NYT branding or another game's name. Internal identifiers keep their old names: the repo, `qualco-wordle` packages, `qukwordle-*` Azure resources, the `dailyq.qualco.co.uk` domain, `dailyq.*` browser storage keys and the Entra app registration ("The Daily Q").
- Sign-in redirect URIs (production and each PR preview) are added and removed by hand on the Entra app. The pipeline only prints them; don't automate it or give the deploy identity rights over the app registration.
- Owner: James Fraser (Head of Infrastructure), who reviews and deploys. Keep explanations brief.
