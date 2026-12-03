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

// prod = production site, dev = PR preview sites.
resource dbs 'Microsoft.Sql/servers/databases@2023-08-01-preview' = [for env in ['prod', 'dev']: {
  parent: sql
  name: 'wordle-${env}'
  location: location
  tags: tags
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

// Prisma/mssql connection string. The password is wrapped in {} so ; and = are safe.
func databaseUrl(server string, db string, user string, pw string) string =>
  'sqlserver://${server}:1433;database=${db};user=${user};password={${pw}};encrypt=true;trustServerCertificate=false;connectionTimeout=60'

// Production settings, merged into what's already there so settings added by
// hand (DAILY_SEED) survive. Preview environments get theirs from the PR workflow.
resource swaSettings 'Microsoft.Web/staticSites/config@2024-04-01' = {
  parent: swa
  name: 'appsettings'
  properties: union(swa.listAppSettings().properties, {
    AAD_CLIENT_ID: authClientId
    AAD_CLIENT_SECRET: authClientSecret
    APPLICATIONINSIGHTS_CONNECTION_STRING: appInsights.properties.ConnectionString
    DATABASE_URL: databaseUrl(sql.properties.fullyQualifiedDomainName, dbs[0].name, sqlAppLogin, sqlAppPassword)
  })
}

output swaName string = swa.name
output swaHostname string = swa.properties.defaultHostname
output sqlServerFqdn string = sql.properties.fullyQualifiedDomainName
output devDatabaseName string = dbs[1].name
