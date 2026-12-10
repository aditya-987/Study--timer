# Export the original, size-specific PNG frames without resampling the artwork.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bytes = [IO.File]::ReadAllBytes((Join-Path $root 'study-timer.ico'))
if ([BitConverter]::ToUInt16($bytes, 2) -ne 1) { throw 'Expected an ICO file.' }
$out = Join-Path $root 'assets/icons'
[IO.Directory]::CreateDirectory($out) | Out-Null
$found = @()
for ($i = 0; $i -lt [BitConverter]::ToUInt16($bytes, 4); $i++) {
    $entry = 6 + 16 * $i
    $size = [int]$bytes[$entry]
    if ($size -eq 0) { $size = 256 }
    $length = [BitConverter]::ToUInt32($bytes, $entry + 8)
    $offset = [BitConverter]::ToUInt32($bytes, $entry + 12)
    if ($offset + $length -gt $bytes.Length) { throw 'Invalid ICO frame bounds.' }
    $frame = New-Object byte[] $length
    [Array]::Copy($bytes, $offset, $frame, 0, $length)
    if ([BitConverter]::ToString($frame, 0, 8) -ne '89-50-4E-47-0D-0A-1A-0A') {
        throw "The $size pixel frame is not PNG encoded."
    }
    [IO.File]::WriteAllBytes((Join-Path $out "study-timer-$size.png"), $frame)
    $found += $size
}
foreach ($size in @(16, 24, 32, 48, 64, 128, 256)) {
    if ($size -notin $found) { throw "Missing required $size pixel frame." }
}
Write-Host "Exported original PNG frames: $($found -join ', ') pixels."
