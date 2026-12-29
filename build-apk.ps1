# Builds the signed app: .\build-apk.ps1  ->  Xpenz.apk
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$node = "$env:LOCALAPPDATA\Programs\nodejs-lts"
if (Test-Path $node) { $env:Path = "$node;$env:Path" }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = "$env:LOCALAPPDATA\Programs\jdk-21" }
function Invoke-Step([scriptblock]$Step) { & $Step; if ($LASTEXITCODE) { throw "Step failed: $Step" } }
Invoke-Step { npm.cmd run build }
Invoke-Step { npx.cmd cap sync android }
Invoke-Step { .\android\gradlew.bat -p android assembleRelease --console=plain -q }
Copy-Item android\app\build\outputs\apk\release\app-release.apk Xpenz.apk -Force
Get-Item Xpenz.apk | Select-Object Name, Length
