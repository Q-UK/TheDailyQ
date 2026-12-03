# The Daily Q

A daily five-letter word game for Qualco UK staff, in the style of Wordle. Players sign in with their Entra ID (Microsoft) accounts, play one puzzle each weekday, and compete on leaderboards.

## Stack
- **Frontend**: React + TypeScript + Vite, Tailwind CSS (light and dark mode)
- **API**: Azure Functions (Node/TypeScript), managed by Azure Static Web Apps
- **Auth**: SWA built-in auth with a custom Entra ID provider, single-tenant (SWA Standard tier)
- **Database**: Azure SQL (serverless / free tier) via Prisma
- **Infra**: Bicep in `/infra`, deployed by GitHub Actions
- **Environments**: production + per-PR SWA preview sites (previews use a separate dev database)
- **Monitoring**: Application Insights, shown in Grafana; alerts via incident.io
- **Tests**: Vitest (engine, API, leaderboard logic) + Playwright end-to-end, run on every PR. E2E runs against the local stack (SWA emulator); tests sign in with the `signIn` helper in `e2e/tests/auth.ts`, which sets the emulator's auth cookie. Real Entra sign-in is not covered by e2e

## Repo layout
```
/apps/web         React front end
/api              Azure Functions
/packages/engine  scoring, hard mode, weekday schedule (pure TypeScript, no I/O)
/prisma           schema + migrations
/infra            Bicep templates
/e2e              Playwright tests
/.github/workflows
```

## Game rules
- 5-letter words, 6 guesses, green/yellow/grey feedback, optional hard mode.
- **UK spelling only**, for both the answers list and the allowed-guesses list. Use our own word lists, not NYT's.
- **Weekdays only.** Puzzle number = weekdays since the launch date. The puzzle rolls over at midnight Europe/London, Monday to Friday. Weekends don't break streaks.
- Daily word = answers list shuffled once with a secret seed, indexed by puzzle number. An admin table can override the word for a given date.
- Scoring handles repeated letters in two passes: first mark exact matches and count the leftover answer letters, then mark yellows only while unmatched copies remain.

## Competition
- Points per day: 6 for solving in 1 guess down to 1 for 6; 0 for a loss or a missed weekday (assumed, not yet confirmed).
- Leaderboards: day, week, month, all-time.
- Department leagues: **average points per player**, counting only players who played. Department comes from Graph `/me?$select=department`, refreshed at sign-in.
- Achievements/badges (e.g. streaks, solved in 2) and a monthly winner kept in a winners table.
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
1. **Foundation**: repo scaffold, Bicep, Entra app registration, Static Web App, sign-in, CI ← **start here**
2. **Game engine**: word lists, weekday schedule, scoring, hard mode, guess API, tests
3. **UI**: grid, keyboard, animations, stats, share grid
4. **Competition**: leaderboards, department leagues, badges, monthly winner
5. **Polish and launch (January 2027)**: e2e tests, monitoring; Teams tab afterwards (likely needs MSAL for silent SSO)

## Notes
- Serverless SQL auto-pause can add about a minute to the first request after idle. Use a long auto-pause delay or the free-tier offer.
- The app's name is **The Daily Q**. Don't use the name "Wordle" or NYT branding in the app. Internal identifiers (repo, `qualco-wordle` packages, `qukwordle-*` Azure resources) keep their names; players don't see them.
- Sign-in redirect URIs (production and each PR preview) are added and removed by hand on the Entra app. The pipeline only prints them; don't automate it or give the deploy identity rights over the app registration.
- Owner: James Fraser (Head of Infrastructure), who reviews and deploys. Keep explanations brief.
