#requires -Version 5.1
<#
.SYNOPSIS
  Guided Cloudflare setup and updates for Jabbity.
.EXAMPLE
  .\Jabbity-Cloudflare.ps1 -Mode Test
.EXAMPLE
  .\Jabbity-Cloudflare.ps1 -Mode Update -Target Stage
#>
[CmdletBinding()]
param(
    [ValidateSet('Menu','Status','Local','Inspect','Update','Verify','Rollback','Report','Test')]
    [string]$Mode = 'Menu',
    [ValidateSet('Stage','Production')]
    [string]$Target = 'Stage',
    [ValidateSet('Browser','Refresh','Token')]
    [string]$Auth = 'Browser'
)
$ErrorActionPreference = 'Stop'
$code = 1
$jobProcess = $null
$watch = [Diagnostics.Stopwatch]::StartNew()
function Write-JabbityStatus([string]$Text) {
    Write-Host ('[{0:00}:{1:00}] {2}' -f [math]::Floor($watch.Elapsed.TotalMinutes),$watch.Elapsed.Seconds,$Text) -ForegroundColor Cyan
}
function Read-JabbityAnswer([string]$Question, [bool]$Hidden, $Pipe) {
    Write-Host ''
    Write-Host 'INPUT REQUIRED' -ForegroundColor Yellow
    if ($Hidden) {
        $privateValue = Read-Host -Prompt $Question -AsSecureString
        $ptr = [IntPtr]::Zero
        try {
            $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($privateValue)
            $Pipe.WriteLine([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr))
        } finally {
            if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
            if ($null -ne $privateValue) { $privateValue.Dispose() }
        }
    } else {
        $response = Read-Host -Prompt $Question
        $Pipe.WriteLine([string]$response)
    }
    $Pipe.Flush()
    Write-JabbityStatus 'Input received. Checking...'
}
function Stop-JabbityChild($Process) {
    if (!$Process -or $Process.HasExited) { return }
    if ($env:OS -eq 'Windows_NT') {
        & "$env:SystemRoot\System32\taskkill.exe" /PID $Process.Id /T /F 2>$null | Out-Null
    } else {
        try { $Process.Kill($true) } catch { $Process.Kill() }
    }
}
Push-Location -LiteralPath $PSScriptRoot
try {
    Write-JabbityStatus 'Jabbity Cloudflare - starting PowerShell interface'
    if ($Mode -eq 'Menu') {
        $actions = @('Inspect','Update','Verify','Local','Status','Report','Rollback','Test')
        Write-Host @'

  1  Inspect Cloudflare resources (read only)
  2  Set up or update Jabbity
  3  Verify deployment and finish device checks
  4  Run the full local rehearsal (several minutes)
  5  Show saved progress and any active run
  6  Show the last report for chat
  7  Roll back a Worker
  8  Quick CLI test (no account or downloads)

'@
        do {
            $pick = [string](Read-Host 'Choose 1-8 and press Enter. Blank exits')
            if ($pick -eq '') { exit 0 }
            if ($pick -notmatch '^[1-8]$') { Write-Host 'Use one number from 1 to 8.' }
        } while ($pick -notmatch '^[1-8]$')
        $Mode = $actions[[int]$pick - 1]
        Write-JabbityStatus "Selected $pick - $Mode"
        if ($Mode -ne 'Test') {
            do {
                $pick = [string](Read-Host 'Choose 1 for staging or 2 for production. Enter uses staging')
                if ($pick -notmatch '^[12]?$') { Write-Host 'Type 1, 2 or press Enter.' }
            } while ($pick -notmatch '^[12]?$')
            $Target = if ($pick -eq '2') { 'Production' } else { 'Stage' }
        }
    }
    Write-JabbityStatus "Starting $Mode / $Target. Ctrl+C stops the current run."
    if (-not (Test-Path -LiteralPath 'cloud/cli/main.mjs')) {
        throw 'Extract the entire Jabbity folder beside this launcher first.'
    }
    $node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$node) {
        Write-Host 'Node.js 24 or later and npm are required. https://nodejs.org/en/download'
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            if ((Read-Host 'Type INSTALL to install Node.js LTS through Windows Package Manager, or Enter to stop') -ceq 'INSTALL') {
                & winget install --id OpenJS.NodeJS.LTS --exact --source winget
                if ($LASTEXITCODE -ne 0) { throw 'Node installation was incomplete. Check the installer.' }
                Write-Host 'Open a new PowerShell window and start this launcher again.'
            }
        }
        exit 2
    }
    # Native PowerShell owns every prompt. Child processes never read the console.
    $tag = 'JB_INPUT_' + [guid]::NewGuid().ToString('N') + '_'
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $node.Source
    $info.WorkingDirectory = $PSScriptRoot
    $info.Arguments = 'cloud/cli/launch.mjs ' + $Mode.ToLowerInvariant() + ' ' + $Target.ToLowerInvariant() + ' ' + $Auth.ToLowerInvariant()
    $info.UseShellExecute = $false
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardInput = $true
    $info.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $info.EnvironmentVariables['JB_INPUT_CHANNEL'] = $tag
    $jobProcess = New-Object System.Diagnostics.Process
    $jobProcess.StartInfo = $info
    Write-JabbityStatus 'Checking Node and loading the deployment tools...'
    if (!$jobProcess.Start()) { throw 'Node failed to start.' }
    $quiet = [Diagnostics.Stopwatch]::StartNew()
    $nextPulse = 5
    while ($true) {
        $lineTask = $jobProcess.StandardOutput.ReadLineAsync()
        while (!$lineTask.Wait(300)) {
            if ($quiet.Elapsed.TotalSeconds -ge $nextPulse) {
                Write-JabbityStatus "Waiting for the current task ($nextPulse seconds without an update)..."
                $nextPulse += 5
            }
            if ($quiet.Elapsed.TotalSeconds -ge 90) {
                Write-Host '----- COPY FOR CHAT -----'
                Write-Host "Jabbity Cloudflare / $Mode / $Target"
                Write-Host 'REVIEW - the manager produced no status for 90 seconds. Check the last progress report before retrying.'
                Write-Host '----- END REPORT -----'
                throw 'Manager stopped responding. Use option 6 to see its last recorded step. Inspect before retrying any live changes.'
            }
        }
        $line = $lineTask.Result
        if ($null -eq $line) { break }
        if ($line.StartsWith($tag,[System.StringComparison]::Ordinal)) {
            $question = $line.Substring($tag.Length) | ConvertFrom-Json
            Read-JabbityAnswer $question.text $question.hidden $jobProcess.StandardInput
        } else { Write-Host $line }
        $quiet.Restart()
        $nextPulse = 5
    }
    if (!$jobProcess.WaitForExit(5000)) { throw 'The manager closed its output but did not exit.' }
    $code = $jobProcess.ExitCode
    Write-JabbityStatus "Finished $Mode with exit code $code."
} catch {
    Write-Host 'Jabbity stopped.' -ForegroundColor Yellow
    Write-Host $_.Exception.Message
} finally {
    if ($jobProcess) {
        try { Stop-JabbityChild $jobProcess } catch { Write-Warning 'Check whether the previous process is still running.' }
        $jobProcess.Dispose()
    }
    Pop-Location
}
exit $code
