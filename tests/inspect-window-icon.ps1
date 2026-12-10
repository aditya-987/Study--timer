# Optional live Windows check; uses the already-created shortcut and existing profile.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Add-Type -Path (Join-Path $root 'scripts/WindowsShell.cs')
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class StudyTimerIconProbe {
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wparam, IntPtr lparam, uint flags, uint timeout, out IntPtr result);
    public static string Save(long window, int kind, string file) {
        IntPtr icon;
        if (SendMessageTimeout(new IntPtr(window), 0x007F, new IntPtr(kind), IntPtr.Zero, 2, 1000, out icon) == IntPtr.Zero || icon == IntPtr.Zero)
            return "No WM_GETICON result";
        // FromHandle borrows Chrome's HICON; never destroy that native handle.
        using (Icon borrowed = Icon.FromHandle(icon))
        using (Bitmap bitmap = borrowed.ToBitmap()) {
            bitmap.Save(file, ImageFormat.Png);
            return bitmap.Width + "x" + bitmap.Height;
        }
    }
}
'@
$report = Get-Content -LiteralPath (Join-Path $root 'shortcut-setup-result.json') -Raw | ConvertFrom-Json
$before = @([StudyTimerSetup.Shell]::Windows($report.ChromePath) | ForEach-Object { $_.Handle })
Start-Process -FilePath $report.Shortcut
Start-Sleep -Seconds 3
$windows = @([StudyTimerSetup.Shell]::Windows($report.ChromePath) | Where-Object { $_.Handle -notin $before -and $_.AppUserModelId -ceq $report.WindowAppUserModelId })
if ($windows.Count -ne 1) { throw 'Expected one newly launched app window.' }
$out = Join-Path $PSScriptRoot 'artifacts'
[IO.Directory]::CreateDirectory($out) | Out-Null
$result = [ordered]@{
    ChromeVersion = $report.ChromeVersion
    SmallIcon = [StudyTimerIconProbe]::Save($windows[0].Handle, 0, (Join-Path $out 'native-icon-small.png'))
    LargeIcon = [StudyTimerIconProbe]::Save($windows[0].Handle, 1, (Join-Path $out 'native-icon-large.png'))
    WindowAppUserModelId = $windows[0].AppUserModelId
}
$result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'native-icon-result.json') -Encoding UTF8
$result | Format-List
