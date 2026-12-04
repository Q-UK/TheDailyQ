# The Daily Q

Daily five-letter word game for Qualco UK. See `CLAUDE.md` for rules and design.

## Local dev
```bash
npm install
npm run dev        # http://localhost:4280 — web, API and mock sign-in (API changes need a restart)
npm test           # Vitest unit tests
npm run e2e        # Playwright end-to-end tests (starts the local stack itself)
```

The game endpoints (`/api/today`, `/api/guess`, `/api/stats`) need a SQL Server at the `DATABASE_URL` in `api/local.settings.example.json`; sign-in and `/api/me` work without one.

First time on Linux/WSL, Playwright's browser needs system libraries:
```bash
npx playwright install chromium
sudo npx playwright install-deps chromium
```

## First-time Azure setup
1. `RG=rg-qualco-wordle GITHUB_REPO=Q-UK/TheDailyQ ./infra/scripts/bootstrap.sh`
2. Add the GitHub secrets it prints, and create `production` and `preview` environments in the repo.
3. Run the **Infra** workflow, then add `https://<swaHostname>/.auth/login/aad/callback` as a redirect URI on the sign-in app.
4. Custom domain (production is **https://dailyq.qualco.co.uk**): add a DNS CNAME `dailyq` → the SWA default hostname, set the repository variable `CUSTOM_DOMAIN=dailyq.qualco.co.uk`, run **Infra** again, and add `https://dailyq.qualco.co.uk/.auth/login/aad/callback` as a redirect URI.
5. Push to `main`; the **App** workflow builds, tests and deploys. PRs get preview sites on the dev database. Each PR's job summary shows the callback URL to add to the sign-in app before you can sign in to that preview.
