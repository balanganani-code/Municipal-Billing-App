using 'infra.bicep'

param env = 'dev'
param application = 'billingplatform'

param sql_server_password = 'Goldylocks@23'
param sql_server_local_admin = 'sqlAdm'
param sql_server_entra_admin = 'db_Owners_BillingPlatform'
param sql_server_entra_SID = '10b44c00-a3fd-4547-94ae-636a4f0ae84e'
