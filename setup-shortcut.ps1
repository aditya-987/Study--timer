<#
.SYNOPSIS
Creates a Chrome App Mode shortcut using the actual running window's AppUserModelID.
.DESCRIPTION
Run as your normal Windows user. Uses the existing Chrome profile and file URL.
Does not pin, change registry settings, clear browser data, or install a helper.
Keep scripts/WindowsShell.cs alongside this script in the project folder.
.EXAMPLE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup-shortcut.ps1
.EXAMPLE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup-shortcut.ps1 -Destination StartMenu -ProfileDirectory "Profile 1"
#>
[CmdletBinding()]
param(
    [ValidateSet('Desktop', 'StartMenu', 'Project')][string]$Destination = 'Desktop',
    [string]$ChromePath,
    [string]$ProfileDirectory,
    [ValidateRange(5, 120)][int]$TimeoutSeconds = 30,
    [switch]$InspectOnly,
    [switch]$SkipLaunchVerification
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = $PSScriptRoot
$index = (Resolve-Path -LiteralPath (Join-Path $root 'index.html')).ProviderPath
$icon = (Resolve-Path -LiteralPath (Join-Path $root 'study-timer.ico')).ProviderPath
$url = ([Uri]$index).AbsoluteUri

if (!$ChromePath) {
    $candidates = @(foreach ($installRoot in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
        if ($installRoot) { Join-Path $installRoot 'Google\Chrome\Application\chrome.exe' }
    })
    $command = Get-Command chrome.exe -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }
    # Read installation discovery keys only; never write registry values.
    foreach ($key in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe')) {
        if (Test-Path $key) { $candidates += (Get-Item $key).GetValue('') }
    }
    $ChromePath = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
}
if (!$ChromePath) { throw 'Chrome was not found. Supply -ChromePath with the path to your existing chrome.exe.' }
$ChromePath = (Resolve-Path -LiteralPath $ChromePath).ProviderPath
if ([IO.Path]::GetFileName($ChromePath) -ine 'chrome.exe') { throw 'ChromePath must identify chrome.exe.' }
if (!('StudyTimerSetup.Shell' -as [type])) { Add-Type -Path (Join-Path $root 'scripts/WindowsShell.cs') }

if ($InspectOnly) {
    [StudyTimerSetup.Shell]::Windows($ChromePath) | Format-List
    exit 0
}

# Stabilize the shortcut to an EXISTING profile; never use --user-data-dir.
$userData = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'
$localState = Join-Path $userData 'Local State'
if (!(Test-Path -LiteralPath $localState -PathType Leaf)) {
    throw 'Existing Chrome profile state was not found. Open installed Google Chrome normally first. Custom user-data directories are not supported by this script.'
}
$state = Get-Content -LiteralPath $localState -Raw | ConvertFrom-Json
$profiles = @($state.profile.info_cache.PSObject.Properties.Name)
if (!$ProfileDirectory) { $ProfileDirectory = $state.profile.last_used }
if (!$ProfileDirectory -or $ProfileDirectory -notin $profiles -or
    $ProfileDirectory -match '[\\/"\x00-\x1f]' -or $ProfileDirectory -in @('.', '..') -or
    !(Test-Path -LiteralPath (Join-Path $userData "$ProfileDirectory\Preferences") -PathType Leaf)) {
    throw "Choose an existing profile using -ProfileDirectory. Existing directories: $($profiles -join ', '). No new profile was created."
}
$arguments = '--profile-directory="{0}" --app="{1}"' -f $ProfileDirectory, $url

function Wait-NewChromeWindow([long[]]$Before) {
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    $previous = ''; $stable = 0
    do {
        $new = @([StudyTimerSetup.Shell]::Windows($ChromePath) | Where-Object { $_.Handle -notin $Before })
        if ($new.Count -gt 1) {
            throw 'More than one new Chrome window appeared. Close the windows opened by setup and rerun without opening other Chrome windows. No identity will be guessed.'
        }
        # Require this app's loaded title as well as a new HWND and explicit ID.
        # Active sessions use mm:ss (or hh:mm:ss), a middle dot, and the subject.
        # A profile picker / ordinary Chrome window must never become the shortcut.
        $pageReady = $new.Count -eq 1 -and (
            $new[0].Title -ceq 'Study Timer' -or
            $new[0].Title -match '^\d{2,}:\d{2}(?::\d{2})? \u00b7 .+$'
        )
        $browserRelaunch = $new.Count -eq 1 -and $new[0].RelaunchCommand -and
            $new[0].RelaunchCommand -notmatch '(?i)--app(?:=|\s)|--app-id(?:=|\s)'
        if ($pageReady -and !$browserRelaunch -and $new[0].AppUserModelId) {
            $identity = "$($new[0].Handle):$($new[0].AppUserModelId)"
            if ($identity -ceq $previous) { $stable++ } else { $stable = 0; $previous = $identity }
            if ($stable -ge 4) { return $new[0] }
        } else { $stable = 0; $previous = '' }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'No unique new Study Timer window with its loaded page title and explicit Shell AppUserModelID appeared. Chrome may have reused an existing window, shown a profile prompt, failed to load the page, or omitted the property. Close the newly opened app/prompt and retry. This script cannot reliably fix grouping for a window without an explicit ID; no synthetic ID is used.'
}

Write-Host "Existing profile: $ProfileDirectory"
Write-Host "Application: $url"
Write-Host 'Opening Study Timer to read its Windows Shell identity. Do not open other Chrome windows during setup.'
$beforeWindows = @([StudyTimerSetup.Shell]::Windows($ChromePath))
$beforeHandles = @($beforeWindows | ForEach-Object { $_.Handle })
Start-Process -FilePath $ChromePath -ArgumentList $arguments
$window = Wait-NewChromeWindow $beforeHandles
$appId = $window.AppUserModelId
# An ID shared by a regular Chrome window cannot isolate the app on the taskbar.
$sharedBrowser = @($beforeWindows | Where-Object {
    $_.AppUserModelId -ceq $appId -and $_.RelaunchCommand -and
    $_.RelaunchCommand -notmatch '(?i)--app(?:=|\s)|--app-id(?:=|\s)'
})
if ($sharedBrowser.Count) {
    throw 'Chrome gave the app the same identity as a regular browser window. A shortcut cannot isolate those windows without changing Chrome behavior. No shortcut was created.'
}
Write-Host "Measured AppUserModelID: $appId"

$folder = switch ($Destination) {
    'Desktop' { [Environment]::GetFolderPath('DesktopDirectory') }
    'StartMenu' { [Environment]::GetFolderPath('Programs') }
    'Project' { $root }
}
if (!$folder -or !(Test-Path -LiteralPath $folder -PathType Container)) { throw 'Shortcut destination is unavailable.' }
$shortcut = Join-Path $folder 'Study Timer (Chrome App).lnk'
$temporary = Join-Path $folder ('.study-timer-' + [Guid]::NewGuid().ToString('N') + '.lnk')
try {
    [StudyTimerSetup.Shell]::CreateShortcut($temporary, $ChromePath, $arguments, $root, $icon, $appId)
    $saved = [StudyTimerSetup.Shell]::ReadShortcut($temporary)
    if ($saved.AppUserModelId -cne $appId -or $saved.Target -ine $ChromePath -or
        $saved.Arguments -cne $arguments -or $saved.Icon -ine $icon -or $saved.IconIndex -ne 0) {
        throw 'Shortcut property verification failed; the destination shortcut was not replaced.'
    }
    if (Test-Path -LiteralPath $shortcut) {
        $backup = $shortcut + '.' + [DateTime]::Now.ToString('yyyyMMdd-HHmmss-fff') + '.bak'
        [IO.File]::Replace($temporary, $shortcut, $backup)
        Write-Host "Previous generated shortcut backed up: $backup"
    } else { [IO.File]::Move($temporary, $shortcut) }
} finally {
    # Exact temporary file created above, within the selected destination only.
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
}

$verified = $false; $verificationId = $null; $verificationError = $null
if (!$SkipLaunchVerification) {
    try {
        # Shell activation can reuse the matching app window. Close only our newly
        # measured window before testing the shortcut, so the check is unambiguous.
        if ([StudyTimerSetup.Shell]::WindowExists($window.Handle)) {
            $owned = @([StudyTimerSetup.Shell]::Windows($ChromePath) | Where-Object { $_.Handle -eq $window.Handle -and $_.AppUserModelId -ceq $appId })
            if ($owned.Count -ne 1) { throw 'Setup window changed before verification; it will not be closed.' }
            [StudyTimerSetup.Shell]::RequestClose($window.Handle) | Out-Null
            $closeDeadline = [DateTime]::UtcNow.AddSeconds(5)
            while ([StudyTimerSetup.Shell]::WindowExists($window.Handle) -and [DateTime]::UtcNow -lt $closeDeadline) { Start-Sleep -Milliseconds 200 }
            if ([StudyTimerSetup.Shell]::WindowExists($window.Handle)) { throw 'The setup window did not close (possibly a page confirmation). Close it manually and rerun; no prompt was dismissed.' }
        }
        Write-Host 'Launching the saved shortcut to verify its window identity...'
        $beforeHandles = @([StudyTimerSetup.Shell]::Windows($ChromePath) | ForEach-Object { $_.Handle })
        Start-Process -FilePath $shortcut
        $second = Wait-NewChromeWindow $beforeHandles
        $verificationId = $second.AppUserModelId
        $verified = $verificationId -ceq $appId
        if (!$verified) { throw 'The shortcut launched a different window identity. Reliable grouping is not confirmed.' }
    } catch { $verificationError = $_.Exception.Message; Write-Warning $verificationError }
}
$finalLink = [StudyTimerSetup.Shell]::ReadShortcut($shortcut)
if ($finalLink.AppUserModelId -cne $appId) {
    $verified = $false
    $verificationError = 'The saved shortcut identity changed after launch; grouping is not confirmed.'
    Write-Warning $verificationError
}
$report = [ordered]@{
    CheckedAt = [DateTimeOffset]::Now.ToString('o')
    ChromePath = $ChromePath
    ChromeVersion = (Get-Item -LiteralPath $ChromePath).VersionInfo.FileVersion
    FileUrl = $url
    ExistingProfileDirectory = $ProfileDirectory
    Shortcut = $shortcut
    Arguments = $arguments
    Icon = $icon
    WindowAppUserModelId = $appId
    ShortcutAppUserModelId = $finalLink.AppUserModelId
    RelaunchedWindowAppUserModelId = $verificationId
    LaunchIdentityVerified = $verified
    VerificationError = $verificationError
    PinnedTaskbarGroupingVisuallyVerified = $false
}
$report | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $root 'shortcut-setup-result.json') -Encoding UTF8
Write-Host "Created: $shortcut"
if ($verified) { Write-Host 'Verified: live window, saved shortcut, and shortcut-launched window have identical AppUserModelIDs.' }
Write-Host 'Close the setup app window when ready. Unpin the OLD Study Timer taskbar entry, then manually pin this NEW shortcut (Show more options > Pin to taskbar).'
Write-Host 'The script verifies identity, not the final pinned taskbar appearance. Test the new pin with all Study Timer windows closed.'
if (!$SkipLaunchVerification -and !$verified) { throw 'Shortcut was saved, but launch identity verification failed. See shortcut-setup-result.json; grouping is not confirmed.' }
