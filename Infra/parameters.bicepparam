using 'infra.bicep'

param env = 'dev'
param application = 'billingplatform'

param sql_server_password = ''
param sql_server_local_admin = 'sqlAdm'
param sql_server_entra_admin = 'SQL Admin'
param sql_server_entra_SID = 'f831d530-55a3-4f7e-bb1f-a48316f20236'
param sql_server_entra_tenantID ='198dec53-7889-4dc6-976b-5b9f7b4df402'
