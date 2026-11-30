# Qualco Word Game

Daily five-letter word game for Qualco UK. See `CLAUDE.md` for rules and design.

## Local dev
```bash
npm install
npm run dev        # http://localhost:4280 — web, API and mock sign-in (API changes need a restart)
npm test
```

## First-time Azure setup
1. `RG=rg-qualco-wordle GITHUB_REPO=qukjfraser/QualcoWordle ./infra/scripts/bootstrap.sh`
2. Add the GitHub secrets it prints, and create `production` and `preview` environments in the repo.
3. Run the **Infra** workflow, then add `https://<swaHostname>/.auth/login/aad/callback` as a redirect URI on the sign-in app.
4. Push to `main`; the **App** workflow builds, tests and deploys. PRs get preview sites on the dev database.
