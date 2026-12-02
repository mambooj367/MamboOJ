param([Parameter(Mandatory=$true)][string]$Executable,
      [Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BrandingShellIcon {
  [DllImport("shell32.dll", CharSet=CharSet.Unicode)]
  public static extern uint ExtractIconEx(string file, int index, [Out] IntPtr[] large, [Out] IntPtr[] small, uint count);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr icon);
}
'@
$path = (Resolve-Path $Executable).Path
$large = New-Object IntPtr[] 1
$small = New-Object IntPtr[] 1
$extracted = [BrandingShellIcon]::ExtractIconEx($path, 0, $large, $small, 1)
Write-Host "ExtractIconEx returned $extracted; large=$($large[0]); small=$($small[0])"
if ($extracted -eq 0 -or
    $large[0] -eq [IntPtr]::Zero -or $small[0] -eq [IntPtr]::Zero) {
    throw 'Windows Shell could not extract both large and small icons from the built EXE.'
}
New-Item $OutputDirectory -ItemType Directory -Force | Out-Null
try {
    foreach ($entry in @(@('large', $large[0]), @('small', $small[0]))) {
        $icon = [System.Drawing.Icon]::FromHandle($entry[1])
        $bitmap = $icon.ToBitmap()
        try {
            $bitmap.Save((Join-Path (Resolve-Path $OutputDirectory).Path ($entry[0] + '.png')), [System.Drawing.Imaging.ImageFormat]::Png)
        } finally { $bitmap.Dispose(); $icon.Dispose() }
    }
} finally {
    [BrandingShellIcon]::DestroyIcon($large[0]) | Out-Null
    [BrandingShellIcon]::DestroyIcon($small[0]) | Out-Null
}
Write-Host "Windows Shell extracted actual EXE icons: $path"
