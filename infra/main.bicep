// The Daily Q: all Azure resources, deployed to one resource group.
targetScope = 'resourceGroup'

@description('Short prefix for resource names.')
param namePrefix string = 'qukwordle'

@description('Region for SQL and monitoring (UK data residency).')
param location string = 'uksouth'

@description('Region for the Static Web App. SWA is not offered in UK regions.')
param swaLocation string = 'westeurope'

@description('Entra group (or user) that administers the SQL server.')
param sqlEntraAdminLogin string

@description('Object ID of sqlEntraAdminLogin.')
param sqlEntraAdminObjectId string

@description('SQL login used by the API. SWA managed functions cannot use managed identity.')
param sqlAppLogin string = 'wordleapp'

@secure()
param sqlAppPassword string

@description('Client ID of the Entra app registration used for sign-in.')
param authClientId string

@secure()
param authClientSecret string

@description('Email for alerts. Empty means alerts fire with no notification (check the portal).')
param alertEmail string = ''

@description('Shared key the scheduler sends to /api/jobs/*. Empty disables the scheduled jobs.')
@secure()
param jobsKey string = ''

@description('Client ID of the Entra app registration for the Daily Q Teams bot (single tenant). Empty means no bot.')
param botAppId string = ''

@description('Client secret of the bot app registration.')
@secure()
param botAppSecret string = ''

@description('SendGrid API key for the monthly email.')
@secure()
param sendgridApiKey string = ''

@description('Sender address for the monthly email (verified in SendGrid).')
param mailFrom string = ''

@description('Custom domain for production, e.g. dailyq.qualco.co.uk. Set it only once its CNAME points at the SWA default hostname, or the deploy fails validation. Empty means the default hostname only.')
param customDomain string = ''

@description('Use the Azure SQL free offer (up to 10 free serverless DBs per subscription).')
param useSqlFreeLimit bool = true

var tags = { app: 'qualco-wordle' }

// ---------- Monitoring ----------
resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${namePrefix}-logs'
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${namePrefix}-ai'
  location: location
  kind: 'web'
  tags: tags
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logs.id
  }
}

// ---------- Alerts ----------
// One action group for all alerts. incident.io can be added here later as a webhook.
resource alertGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: '${namePrefix}-alerts'
  location: 'global'
  tags: tags
  properties: {
    groupShortName: 'DailyQ'
    enabled: true
    emailReceivers: empty(alertEmail) ? [] : [
      { name: 'owner', emailAddress: alertEmail, useCommonAlertSchema: true }
    ]
  }
}

// API server errors (5xx). 4xx are normal (e.g. "not in word list") so they don't count.
// A log query rather than the requests/failed metric, which also counts 4xx.
resource apiErrorsAlert 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: '${namePrefix}-api-5xx'
  location: location
  tags: tags
  properties: {
    displayName: 'The Daily Q: API server errors'
    description: 'More than 3 API requests returned 5xx in 15 minutes (e.g. database down, missing DAILY_SEED).'
    severity: 1
    enabled: true
    scopes: [appInsights.id]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: 'requests | where toint(resultCode) >= 500'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 3
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [alertGroup.id] }
  }
}

// ---------- Database ----------
resource sql 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: '${namePrefix}-sql'
  location: location
  tags: tags
  properties: {
    // SQL auth stays on for the API login; humans use Entra.
    administratorLogin: sqlAppLogin
    administratorLoginPassword: sqlAppPassword
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled'
    administrators: {
      administratorType: 'ActiveDirectory'
      login: sqlEntraAdminLogin
      sid: sqlEntraAdminObjectId
      tenantId: tenant().tenantId
      principalType: 'Group'
      azureADOnlyAuthentication: false
    }
  }
}

// Managed functions have no fixed egress IPs, so allow Azure-hosted callers.
resource sqlAllowAzure 'Microsoft.Sql/servers/firewallRules@2023-08-01-preview' = {
  parent: sql
  name: 'AllowAllWindowsAzureIps'
  properties: { startIpAddress: '0.0.0.0', endIpAddress: '0.0.0.0' }
}

// prod = production site, dev = PR preview sites, beta = the testers' site.
// Production is provisioned Basic (always on, ~£4/month): the serverless free offer's
// 100,000 vCore-seconds a month run out within weeks of normal daytime play, after
// which the database pauses until the next month. Dev and beta stay on the free offer.
var serverlessFree = {
  sku: { name: 'GP_S_Gen5_2', tier: 'GeneralPurpose', family: 'Gen5', capacity: 2 }
  properties: {
    collation: 'SQL_Latin1_General_CP1_CI_AS'
    maxSizeBytes: 34359738368 // 32 GB, the free-offer cap
    autoPauseDelay: 60
    minCapacity: json('0.5')
    useFreeLimit: useSqlFreeLimit
    freeLimitExhaustionBehavior: useSqlFreeLimit ? 'AutoPause' : null
    requestedBackupStorageRedundancy: 'Local'
  }
}
var basicAlwaysOn = {
  sku: { name: 'Basic', tier: 'Basic', capacity: 5 }
  properties: {
    collation: 'SQL_Latin1_General_CP1_CI_AS'
    maxSizeBytes: 2147483648 // 2 GB, the Basic maximum
    useFreeLimit: false
    requestedBackupStorageRedundancy: 'Local'
  }
}

resource dbs 'Microsoft.Sql/servers/databases@2023-08-01-preview' = [for env in ['prod', 'dev', 'beta']: {
  parent: sql
  name: 'wordle-${env}'
  location: location
  tags: tags
  sku: env == 'prod' ? basicAlwaysOn.sku : serverlessFree.sku
  properties: env == 'prod' ? basicAlwaysOn.properties : serverlessFree.properties
}]

// ---------- Static Web App ----------
resource swa 'Microsoft.Web/staticSites@2024-04-01' = {
  name: '${namePrefix}-swa'
  location: swaLocation
  tags: tags
  sku: { name: 'Standard', tier: 'Standard' }
  properties: {
    stagingEnvironmentPolicy: 'Enabled'
    allowConfigFileUpdates: true
    buildProperties: { skipGithubActionWorkflowGeneration: true }
  }
}

// Production's public address. SWA validates the CNAME and issues a free, auto-renewed certificate.
resource domain 'Microsoft.Web/staticSites/customDomains@2024-04-01' = if (!empty(customDomain)) {
  parent: swa
  name: empty(customDomain) ? 'none' : customDomain
  properties: { validationMethod: 'cname-delegation' }
}

// Where people (and Teams) reach production. The default hostname keeps working too.
var appHost = empty(customDomain) ? swa.properties.defaultHostname : customDomain

// Prisma/mssql connection string. The password is wrapped in {} so ; and = are safe.
func databaseUrl(server string, db string, user string, pw string) string =>
  'sqlserver://${server}:1433;database=${db};user=${user};password={${pw}};encrypt=true;trustServerCertificate=false;connectionTimeout=60'

// Production settings, merged into what's already there so settings added by
// hand (DAILY_SEED) survive. Preview environments get theirs from the PR workflow.
resource swaSettings 'Microsoft.Web/staticSites/config@2024-04-01' = {
  parent: swa
  name: 'appsettings'
  dependsOn: [domain] // APP_URL may name the custom domain
  properties: union(swa.listAppSettings().properties, {
    AAD_CLIENT_ID: authClientId
    AAD_CLIENT_SECRET: authClientSecret
    AAD_TENANT_ID: tenant().tenantId // for Graph name lookups with the sign-in app
    APPLICATIONINSIGHTS_CONNECTION_STRING: appInsights.properties.ConnectionString
    DATABASE_URL: databaseUrl(sql.properties.fullyQualifiedDomainName, dbs[0].name, sqlAppLogin, sqlAppPassword)
    APP_URL: 'https://${appHost}'
    JOBS_KEY: jobsKey
    BOT_APP_ID: botAppId
    BOT_APP_SECRET: botAppSecret
    BOT_TENANT_ID: tenant().tenantId
    SENDGRID_API_KEY: sendgridApiKey
    MAIL_FROM: mailFrom
  })
}

// ---------- Teams bot ----------
// Sends each player a personal lunchtime reminder. Teams calls the API at
// /api/bot/messages; the app registration itself is created by hand.
resource bot 'Microsoft.BotService/botServices@2022-09-15' = if (!empty(botAppId)) {
  name: '${namePrefix}-bot'
  location: 'global'
  tags: tags
  sku: { name: 'F0' }
  kind: 'azurebot'
  dependsOn: [domain] // the endpoint may be on the custom domain
  properties: {
    displayName: 'The Daily Q'
    description: 'Lunchtime reminders for The Daily Q'
    endpoint: 'https://${appHost}/api/bot/messages'
    msaAppId: botAppId
    msaAppType: 'SingleTenant'
    msaAppTenantId: tenant().tenantId
    disableLocalAuth: false
  }
}

resource botTeams 'Microsoft.BotService/botServices/channels@2022-09-15' = if (!empty(botAppId)) {
  parent: bot
  name: 'MsTeamsChannel'
  location: 'global'
  properties: {
    channelName: 'MsTeamsChannel'
    properties: { isEnabled: true }
  }
}

// ---------- Scheduled jobs ----------
// SWA managed functions can't run on a timer, so Logic Apps call /api/jobs/* on a
// schedule (London time) with the shared key. The API decides whether there's work
// (e.g. no reminder on bank holidays; the monthly email only on the month's first puzzle day).
var schedules = [
  { name: 'reminder', path: 'jobs/reminder', hour: 12, retry: false } // lunchtime Teams messages; a retry could message people twice
  { name: 'monthly-email', path: 'jobs/monthly-report', hour: 9, retry: true } // safe to retry: never sends twice
]

resource jobs 'Microsoft.Logic/workflows@2019-05-01' = [for job in schedules: if (!empty(jobsKey)) {
  name: '${namePrefix}-${job.name}'
  location: location
  tags: tags
  properties: {
    state: 'Enabled'
    parameters: {
      jobsKey: { value: jobsKey }
      url: { value: 'https://${swa.properties.defaultHostname}/api/${job.path}' }
    }
    definition: {
      '$schema': 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#'
      contentVersion: '1.0.0.0'
      parameters: {
        jobsKey: { type: 'securestring' }
        url: { type: 'string' }
      }
      triggers: {
        weekdays: {
          type: 'Recurrence'
          recurrence: {
            frequency: 'Week'
            interval: 1
            timeZone: 'GMT Standard Time'
            schedule: { weekDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], hours: [job.hour], minutes: [0] }
          }
        }
      }
      actions: {
        call: {
          type: 'Http'
          inputs: {
            method: 'POST'
            uri: '@{parameters(\'url\')}'
            headers: { 'x-jobs-key': '@{parameters(\'jobsKey\')}' }
            retryPolicy: job.retry ? { type: 'exponential', count: 3, interval: 'PT1M' } : { type: 'none' }
          }
          runtimeConfiguration: { secureData: { properties: ['inputs'] } }
        }
      }
    }
  }
}]

output swaName string = swa.name
output swaHostname string = swa.properties.defaultHostname
output appUrl string = 'https://${appHost}'
output sqlServerFqdn string = sql.properties.fullyQualifiedDomainName
output devDatabaseName string = dbs[1].name
output betaDatabaseName string = dbs[2].name
