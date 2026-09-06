targetScope = 'resourceGroup'

@description('env level used in naming convention')
param env string

@description('application name used in naming convention')
param application string

@description(' sql server password')
@secure()
param sql_server_password string

@description('SQL Server local admin')
param sql_server_local_admin string

param sql_server_entra_admin string
param sql_server_entra_SID string

//variables used in the script that are dynamically fetched

var region = resourceGroup().location
var tenantID = subscription().tenantId


resource vnet 'Microsoft.Network/virtualNetworks@2025-07-01' = {
  name: 'vnet-${application}-${env}'
  location: region
  properties:{
    addressSpace: {
      addressPrefixes: ['172.0.0.0/23']
    }
  }
}

resource snet_data 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-data-dev'
    properties: {
      addressPrefix: '172.0.0.0/25'
    }  
}

resource snet_psql 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-psql-dev'
    properties: {
      addressPrefix: '172.0.0.128/25'
    }  
}

resource snet_app 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-app-dev'
  properties: {
    addressPrefix: '172.0.1.0/25'
  }  
}

resource private_dns_postgres 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: 'privatelink.postgres.database.azure.com'
  location: 'global'
}

resource private_dns_keyvault 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: '-	privatelink.vaultcore.azure.net'
  location: 'global'
}


resource keyvault 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: 'kv-${application}-${env}'
  location: region
  properties: {
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    enablePurgeProtection: true
    enabledForDeployment: false
    enabledForDiskEncryption: false
    enabledForTemplateDeployment: false
    tenantId: tenantID
    sku: {
      name: 'standard'
      family: 'A'
    }
    networkAcls: {
      defaultAction: 'Deny'
      bypass: 'None'
    }
  }
}

resource pe_keyvault 'Microsoft.Network/privateEndpoints@2025-07-01' = {
  name: 'pe-kv-${application}-${env}'
  location: region
  properties:{
    privateLinkServiceConnections: [
      {
        name: 'pe-kv-${application}-${env}-connection'
        properties:{
          privateLinkServiceId:keyvault.id
          groupIds: [
            'vault'
          ]
        }
      }
    ]
    subnet:{
      id: snet_data.id
    }
    ipConfigurations: []
    customDnsConfigs: []
    ipVersionType: 'IPv4'
  }
}

resource psql 'Microsoft.DBforPostgreSQL/flexibleServers@2025-08-01' = {
  name: 'psql-${application}-${env}'
  location: region
  sku:{
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties:{
    administratorLogin: sql_server_local_admin
    administratorLoginPassword: sql_server_password
    availabilityZone: '1'
    backup: {
      geoRedundantBackup: 'Disabled'
      backupRetentionDays: 7
    }
    highAvailability:{
      mode:'Disabled'
    }
    network:{
      publicNetworkAccess: 'Disabled'
      delegatedSubnetResourceId: snet_psql.id
      privateDnsZoneArmResourceId: private_dns_postgres.id
    }
    authConfig: {
      activeDirectoryAuth: 'Enabled'
      passwordAuth: 'Enabled'
      tenantId: tenantID
    }
    storage: {
      storageSizeGB: 64
    }    
  }
}

resource sql_admins 'Microsoft.DBforPostgreSQL/flexibleServers/administrators@2025-08-01' = {
  parent: psql
  name: sql_server_entra_SID
  properties: {
    principalType: 'Group'
    principalName: sql_server_entra_admin
    tenantId: tenantID
  }
}

resource psql_db 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2025-08-01' = {
  parent: psql
  name: 'db_${application}'
  properties: {
    charset: 'UTF8'
    collation: 'en_US.UTF8'  
  }
}

resource web_farm 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'asp-${application}-${env}'
  location: region
  sku: 'B1'
  kind: 'linux'
}

resource web_app 'Microsoft.Web/sites@2025-03-01' = {
  name: 'wa-${application}-${env}'
  location: region
  properties: {
    serverFarmId: web_farm.id
    siteConfig: {
      linuxFxVersion: 'PHP|8.5'
    }
  }  
}

resource mi 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: 'mi-${application}-${env}'
  location: region
}

