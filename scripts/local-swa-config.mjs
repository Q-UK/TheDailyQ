// The SWA CLI tries real Entra sign-in when the config has a custom provider.
// For local dev, write a copy without the `auth` block so the CLI's mock
// login form is used instead. The real config is what gets deployed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const config = JSON.parse(readFileSync('apps/web/public/staticwebapp.config.json', 'utf8'));
delete config.auth;
mkdirSync('.deploy/swa-local', { recursive: true });
writeFileSync('.deploy/swa-local/staticwebapp.config.json', JSON.stringify(config, null, 2));
