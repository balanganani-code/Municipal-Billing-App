$rsg = 'rg-billingplatform-dev'
$location = 'southafricanorth'

New-AzResourceGroup -Name $rsg -Location $location

New-AzResourceGroupDeployment `
    -ResourceGroupName $rsg `
    -TemplateFile ".\infra.bicep" `
    -TemplateParameterFile ".\parameters.bicepparam" 