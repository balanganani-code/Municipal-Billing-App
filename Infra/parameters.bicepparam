using 'infra.bicep'

param env = 'dev'
param application = 'billingplatform'

param sql_server_password = 'p@ssw0rd'
param sql_server_local_admin = 'sqlAdm'
param sql_server_entra_admin = 'SQL Admin'
param sql_server_entra_SID = 'f831d530-55a3-4f7e-bb1f-a48316f20236'

param entra_api_client_id = '212c4e74-8e2b-458f-a824-bca822b6f8c3'
param entra_external_tenant_id = '91f41df0-78b8-4dbc-af2d-f06a65d39853'
param entra_external_api_client_id = '37a98e70-c228-44fe-ae7e-5d7da1886b4a'
param entra_external_graph_client_secret = 'weu8Q~BhcraOIexuK4aC1R392JiE5tFlmevOvb6u'
