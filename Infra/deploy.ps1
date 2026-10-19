$rsg = 'rg-billingplatform-dev'
$location = 'southafricanorth'

$state = Get-AzResourceGroup -Name $rsg -ErrorAction SilentlyContinue

if (-not $state) {
    Write-Host "Resource group does not exist. Creating $rsg..."
    New-AzResourceGroup -Name $rsg -Location $location
}
else {
    Write-Host "Resource group $rsg already exists."
}

New-AzResourceGroupDeployment `
    -ResourceGroupName $rsg `
    -TemplateFile ".\infra.bicep" `
    -TemplateParameterFile ".\parameters.bicepparam" 