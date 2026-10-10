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

param entra_api_client_id string
param entra_external_tenant_id string
param entra_external_api_client_id string
param entra_external_graph_client_secret string

//variables used in the script that are dynamically fetched

var region = resourceGroup().location
var tenantID = subscription().tenantId
var uniqueSuffix = uniqueString(resourceGroup().id)


resource vnet 'Microsoft.Network/virtualNetworks@2025-07-01' = {
  name: 'vnet-${application}-${env}'
  location: region
  properties:{
    addressSpace: {
      addressPrefixes: ['172.16.0.0/23']
    }
  }
}

resource snet_data 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-data-${env}'
    properties: {
      addressPrefix: '172.16.0.0/25'
    }  
}

resource snet_psql 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-psql-${env}'
    properties: {
      addressPrefix: '172.16.0.128/25'
      delegations: [
        {
          name: 'Microsoft.DBforPostgreSQL/flexibleServers'
          properties: {
            serviceName: 'Microsoft.DBforPostgreSQL/flexibleServers'
          }
        }
      ]
    }
    dependsOn:[
      snet_data
    ]  
}

resource snet_app 'Microsoft.Network/virtualNetworks/subnets@2025-07-01' = {
  parent:vnet
  name: 'snet-app-${env}'
  properties: {
    addressPrefix: '172.16.1.0/25'
    delegations: [
      {
        name: 'Microsoft.Web/serverFarms'
        properties: {
          serviceName: 'Microsoft.Web/serverFarms'
        }
      }
    ]
  }  
  dependsOn: [
    snet_psql
  ]
}

resource private_dns_postgres 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: 'privatelink.postgres.database.azure.com'
  location: 'global'
}

resource private_dns_keyvault 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: 'privatelink.vaultcore.azure.net'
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

resource kv_secret_db_host 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'db-host'

  properties: {
    value: '${psql.name}.postgres.database.azure.com'
  }
}

resource kv_secret_db_name 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'db-name'

  properties: {
    value: psql_db.name
  }
}

resource kv_secret_db_user 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'db-user'

  properties: {
    value: sql_server_local_admin
  }
}

resource kv_secret_db_password 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'db-password'

  properties: {
    value: sql_server_password
  }
}

resource kv_secret_entra_api_client_id 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'entra_api_client_id'

  properties: {
    value: entra_api_client_id
  }
}

resource kv_secret_entra_tenant_id 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'entra_tenant_id'

  properties: {
    value: tenantID
  }
}

resource kv_secret_entra_external_tenant_id 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'entra_external_tenant_id'

  properties: {
    value: entra_external_tenant_id
  }
}

resource kv_secret_entra_external_api_client_id 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'entra_external_api_client_id'

  properties: {
    value: entra_external_api_client_id
  }
}

resource kv_secret_entra_external_graph_client_secret 'Microsoft.KeyVault/vaults/secrets@2025-05-01' = {
  parent: keyvault
  name: 'entra_external_graph_client_secret'

  properties: {
    value: entra_external_graph_client_secret
  }
}

resource pe_keyvault_dns 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2025-07-01' = {
  parent: pe_keyvault
  name: 'default'

  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'keyvault'
        properties: {
          privateDnsZoneId: private_dns_keyvault.id
        }
      }
    ]
  }
}

resource postgres_dns_link 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = {
  parent: private_dns_postgres
  name: 'link-postgres-${application}-${env}'
  location: 'global'

  properties: {
    virtualNetwork: {
      id: vnet.id
    }
    registrationEnabled: false
  }
}

resource keyvault_dns_link 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = {
  parent: private_dns_keyvault
  name: 'link-keyvault-${application}-${env}'
  location: 'global'

  properties: {
    virtualNetwork: {
      id: vnet.id
    }
    registrationEnabled: false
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
    version: '16'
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
  dependsOn: [
    postgres_dns_link
  ]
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

resource mi_wa 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: 'mi-wa-${application}-${env}'
  location: region
}

resource mi_api 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: 'mi-api-${application}-${env}'
  location: region
}

resource web_farm 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'asp-${application}-${env}'
  location: region
  properties: {
    reserved: true
  }
  sku: {
    name: 'B1'
    capacity: 1
  }
  kind: 'linux'
}

resource web_app 'Microsoft.Web/sites@2025-03-01' = {
  name: 'wa-${application}-${env}-${uniqueSuffix}'
  location: region
  properties: {
    serverFarmId: web_farm.id
    siteConfig: {
      linuxFxVersion: 'PHP|8.5'
    }
    virtualNetworkSubnetId: snet_app.id
    httpsOnly: true
    keyVaultReferenceIdentity: mi_wa.id
  }
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${mi_wa.id}': {}
    }
  } 
}

resource api_app 'Microsoft.Web/sites@2025-03-01' = {
  name: 'api-${application}-${env}-${uniqueSuffix}'
  location: region
  properties: {
    serverFarmId: web_farm.id
    siteConfig: {
      linuxFxVersion: 'PYTHON|3.14'
      appSettings: [
        {
          name: 'DB_HOST'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_db_host.properties.secretUri})'
        }
        {
          name: 'DB_NAME'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_db_name.properties.secretUri})'
        }
        {
          name: 'DB_USER'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_db_user.properties.secretUri})'
        }
        {
          name: 'DB_PASSWORD'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_db_password.properties.secretUri})'
        }
        {
          name: 'ENTRA_API_CLIENT_ID'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_entra_api_client_id.properties.secretUri})'
        }
        {
          name: 'ENTRA_TENANT_ID'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_entra_tenant_id.properties.secretUri})'
        }
        {
          name: 'ENTRA_EXTERNAL_TENANT_ID'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_entra_external_tenant_id.properties.secretUri})'
        }
        {
          name: 'ENTRA_EXTERNAL_API_CLIENT_ID'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_entra_external_api_client_id.properties.secretUri})'
        }
        {
          name: 'ENTRA_EXTERNAL_GRAPH_CLIENT_SECRET'
          value: '@Microsoft.KeyVault(SecretUri=${kv_secret_entra_external_graph_client_secret.properties.secretUri})'
        }
        
      ]
    }
    virtualNetworkSubnetId: snet_app.id
    httpsOnly: true
    keyVaultReferenceIdentity: mi_api.id
  }
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${mi_api.id}': {}
    }
  }
  dependsOn: [
    web_app
  ]
}

var keyVaultSecretsUserRoleDefinitionId = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '4633458b-17de-408a-b874-0445c86b69e6'
)

resource kv_secrets_user_role_wa 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyvault.id, mi_wa.id, keyVaultSecretsUserRoleDefinitionId)
  scope: keyvault

  properties: {
    roleDefinitionId: keyVaultSecretsUserRoleDefinitionId
    principalId: mi_wa.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource kv_secrets_user_role_api 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyvault.id, mi_api.id, keyVaultSecretsUserRoleDefinitionId)
  scope: keyvault

  properties: {
    roleDefinitionId: keyVaultSecretsUserRoleDefinitionId
    principalId: mi_api.properties.principalId
    principalType: 'ServicePrincipal'
  }
}
