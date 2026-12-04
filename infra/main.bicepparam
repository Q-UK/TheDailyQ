using 'main.bicep'

// Fill these in (non-secret). Secrets come from GitHub Actions secrets.
param sqlEntraAdminLogin = readEnvironmentVariable('SQL_ENTRA_ADMIN_LOGIN', '')
param sqlEntraAdminObjectId = readEnvironmentVariable('SQL_ENTRA_ADMIN_OBJECT_ID', '')
param authClientId = readEnvironmentVariable('AUTH_CLIENT_ID', '')
param authClientSecret = readEnvironmentVariable('AUTH_CLIENT_SECRET', '')
param sqlAppPassword = readEnvironmentVariable('SQL_APP_PASSWORD', '')
param alertEmail = readEnvironmentVariable('ALERT_EMAIL', '')
param jobsKey = readEnvironmentVariable('JOBS_KEY', '')
param botAppId = readEnvironmentVariable('BOT_APP_ID', '')
param botAppSecret = readEnvironmentVariable('BOT_APP_SECRET', '')
param sendgridApiKey = readEnvironmentVariable('SENDGRID_API_KEY', '')
param mailFrom = readEnvironmentVariable('MAIL_FROM', '')
param customDomain = readEnvironmentVariable('CUSTOM_DOMAIN', '')
