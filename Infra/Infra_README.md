Files | Description | Conditions

deploy.ps1 | PowerShell script to deploy infrastructure | User needs to be authenticated to run
infra.bicep | Bicep file used to create infrastructure | Requires parameters.bicepparam
parameters.bicepparam | Parameter file for infra.bicep |

Authenication steps for Infra deployment:

- Open powershell
- install-module -name az
- login-azaccount -Tenant "TenantID" ##Update with TenantID
- Change directory to Infra directory
- .\deploy.ps1


Steps to deploy infra:
1.	Deploy the infrastructure using the bicep file
2.	Add the API server managed identity to the SQL admin group
3.	Initialise the Postgres instance using the API server
4.	Deploy the API application
5.	Deploy the web application
