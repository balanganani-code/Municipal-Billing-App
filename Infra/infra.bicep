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
param sql_server_entra_tenantID string

//variables used in the script that are dynamically fetched

var region_deployment = resourceGroup().location
var subID = subscription().subscriptionId
