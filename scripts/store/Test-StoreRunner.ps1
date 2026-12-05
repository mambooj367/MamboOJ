$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if ($env:RUNNER_NAME -cne 'MAMBO' -or $identity.User.Value -ne 'S-1-5-20') {
    throw 'Run this audit on MAMBO as NT AUTHORITY\NETWORK SERVICE.'
}

$storeRoot = 'C:\Dat\StoreUploader'
$legacyTask = 'MamboOJ Store Updater'
$legacyCommand = 'StoreUploader|update-store\.bat|test-upload\.js|check-store\.js|prepare-update\.ps1'
$manualRunnerCommand = 'run(?:-helper)?\.cmd|Runner\.Listener\.exe'
$runnerRoot = $null

Write-Host "Runner account: $($identity.Name)"
Write-Host "Runner session ID: $([Diagnostics.Process]::GetCurrentProcess().SessionId)"
try {
    $service = Get-CimInstance -ClassName Win32_Service -Filter "Name = 'actions.runner.mambooj367-MamboOJ.MAMBO'"
    if (-not $service) {
        Write-Warning 'The MAMBO Windows service was not visible to the runner account.'
    } else {
        $service | Select-Object Name, State, StartMode, StartName, ProcessId | Format-List | Out-String | Write-Host
        if ($service.PathName -match '^\s*"?(.+?)\\bin\\RunnerService\.exe(?:"|\s|$)') {
            $runnerRoot = $Matches[1]
            $legacyCommand += '|' + [regex]::Escape($runnerRoot) + '\\(?:run(?:-helper)?\.cmd|bin\\Runner\.Listener\.exe)'
        }
    }
} catch {
    Write-Warning "Could not read MAMBO service configuration. $($_.Exception.Message)"
}

try {
    $tasks = @(Get-ScheduledTask | Where-Object {
        $_.TaskName -eq $legacyTask -or
        ($_.Actions | Where-Object {
            "$($_.Execute) $($_.Arguments) $($_.WorkingDirectory)" -match $legacyCommand -or
            ($runnerRoot -and ([string]$_.WorkingDirectory).TrimEnd('\') -eq $runnerRoot -and
                "$($_.Execute) $($_.Arguments)" -match $manualRunnerCommand)
        })
    })
    if (-not ($tasks | Where-Object TaskName -EQ $legacyTask)) {
        Write-Host 'MamboOJ Store Updater is not visible to NETWORK SERVICE.'
    }
    foreach ($task in $tasks) {
        $triggers = @($task.Triggers | Where-Object Enabled)
        Write-Host "Scheduled task: $($task.TaskPath)$($task.TaskName) | state: $($task.State) | enabled: $($task.Settings.Enabled) | enabled triggers: $($triggers.Count)"
    }
} catch {
    Write-Warning "Could not read Task Scheduler as NETWORK SERVICE. $($_.Exception.Message)"
}

try {
    $startupEntries = @(Get-CimInstance -ClassName Win32_StartupCommand |
        Where-Object { $_.Name -eq $legacyTask -or $_.Command -match $legacyCommand })
    foreach ($entry in $startupEntries) {
        Write-Host "Matching Windows startup entry: $($entry.Name) | location: $($entry.Location)"
    }
    if ($startupEntries.Count -eq 0) {
        Write-Host 'No matching Windows startup entries are visible to NETWORK SERVICE.'
    }
} catch {
    Write-Warning "Could not read Windows startup entries. $($_.Exception.Message)"
}

$prepared = Join-Path $storeRoot 'prepared'
$product = Join-Path $prepared '9P2G1TVC1ZPX'
foreach ($path in @($storeRoot, $prepared, $product)) {
    if (-not (Test-Path -LiteralPath $path -PathType Container)) {
        [IO.Directory]::CreateDirectory($path) | Out-Null
        Write-Host "Created staging directory: $path"
    }
    $directory = Get-Item -LiteralPath $path -Force
    if ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Expected a local staging directory without a junction or symlink: $path"
    }
}

Write-Host 'StoreUploader entries (names only):'
Get-ChildItem -LiteralPath $storeRoot -Force | ForEach-Object { Write-Host "  $($_.Name)" }
$dryRuns = Join-Path $storeRoot 'dry-runs'
if (Test-Path -LiteralPath $dryRuns -PathType Container) {
    Write-Host 'Existing dry-run folders:'
    Get-ChildItem -LiteralPath $dryRuns -Directory | ForEach-Object { Write-Host "  $($_.Name)" }
}
$entries = @(Get-ChildItem -LiteralPath $product -Force)
Write-Host "Listed prepared product directory. Entries: $($entries.Count)"

$probeName = '.permission-probe-' + [guid]::NewGuid()
$probe = Join-Path $product $probeName
[IO.Directory]::CreateDirectory($probe) | Out-Null
try {
    $marker = 'probe.txt'
    [IO.File]::WriteAllText((Join-Path $probe $marker), $probeName)
    $renamed = Join-Path $product ($probeName + '-renamed')
    [IO.Directory]::Move($probe, $renamed)
    $probe = $renamed
    if ([IO.File]::ReadAllText((Join-Path $probe $marker)) -cne $probeName) {
        throw 'The prepared directory permission probe could not read back its marker.'
    }
} finally {
    [IO.File]::Delete((Join-Path $probe 'probe.txt'))
    [IO.Directory]::Delete($probe)
}
Write-Host "PASS: NETWORK SERVICE listed, wrote, renamed, read and cleaned up a probe under $product."
