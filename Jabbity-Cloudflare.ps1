#requires -Version 5.1
<#
.SYNOPSIS
    Start Jabbity's Cloudflare manager from any working directory.
.EXAMPLE
    .\Jabbity-Cloudflare.ps1 -Mode Inspect
.EXAMPLE
    .\Jabbity-Cloudflare.ps1 -Mode Update -Target Stage
#>
[CmdletBinding()]
param(
    [ValidateSet("Menu","Status","Local","Inspect","Update","Verify","Rollback","Report","Test")]
    [string]$Mode = "Menu",
    [ValidateSet("Stage","Production")]
    [string]$Target = "Stage"
)
$ErrorActionPreference = "Stop"
$code = 1
Push-Location -LiteralPath $PSScriptRoot
try {
    $node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $major = if ($node) { [int](& $node.Source -p "process.versions.node.split('.')[0]") } else { 0 }
    if ($major -lt 24) {
        Write-Host "Jabbity needs Node.js 24 or later, including npm, to run its tests and Cloudflare tools."
        Write-Host "Get the LTS installer from https://nodejs.org/en/download"
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            $answer = Read-Host "Type INSTALL to install Node.js LTS using Windows Package Manager, or press Enter to stop"
            if ($answer -ceq "INSTALL") {
                & winget install --id OpenJS.NodeJS.LTS --exact --source winget
                if ($LASTEXITCODE -ne 0) { throw "Node installation was incomplete. Check the installer before retrying." }
                Write-Host "Open a new PowerShell window and start this launcher again."
            }
        }
        $code = 2
    } else {
        if (-not (Test-Path -LiteralPath 'cloud/cli/main.mjs')) {
            throw 'Extract the entire Jabbity folder and run this file beside package.json.'
        }
        & $node.Source 'cloud/cli/main.mjs' $Mode.ToLowerInvariant() $Target.ToLowerInvariant()
        $code = $LASTEXITCODE
    }
} catch {
    Write-Host "Jabbity could not start. Check the extracted folder and Node installation." -ForegroundColor Yellow
    Write-Host $_.Exception.Message
}
finally { Pop-Location }
exit $code
