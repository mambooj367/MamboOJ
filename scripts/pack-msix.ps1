$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $repo 'build/msix'
$layout = Join-Path $root 'layout'
$output = Join-Path $root 'MamboOJ-Utilities-win-x64.msix'

function Get-Sha256([string]$Path) {
    $stream = [System.IO.File]::OpenRead($Path)
    $algorithm = [System.Security.Cryptography.SHA256]::Create()
    try {
        return ([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-', '').ToLowerInvariant()
    }
    finally {
        $algorithm.Dispose()
        $stream.Dispose()
    }
}

# Use a Windows SDK x64 tool, including the SDK installed on GitHub Windows runners.
$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
$sdk = Get-ChildItem $kits -Directory |
    Where-Object { $_.Name -match '^10\.0\.\d+\.0$' } |
    Sort-Object { [Version]$_.Name } -Descending |
    Where-Object { Test-Path (Join-Path $_.FullName 'x64/MakeAppx.exe') } |
    Select-Object -First 1
if (-not $sdk) { throw 'Install Windows SDK with MakeAppx.exe before packaging.' }
$makeAppx = Join-Path $sdk.FullName 'x64/MakeAppx.exe'
$makePri = Join-Path $sdk.FullName 'x64/MakePri.exe'
if (-not (Test-Path $makePri)) { throw 'Install Windows SDK with MakePri.exe.' }

[xml]$manifest = Get-Content (Join-Path $layout 'AppxManifest.xml') -Raw
$ns = New-Object System.Xml.XmlNamespaceManager($manifest.NameTable)
$ns.AddNamespace('p', 'http://schemas.microsoft.com/appx/manifest/foundation/windows10')
$identity = $manifest.SelectSingleNode('/p:Package/p:Identity', $ns)
if ($identity.Name -cne 'MamboOJ.MamboOJUtilities' -or
    $identity.Publisher -cne 'CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834' -or
    $identity.ProcessorArchitecture -cne 'x64' -or
    $manifest.Package.Properties.PublisherDisplayName -cne 'MamboOJ') {
    throw 'Manifest identity differs from the official Partner Center identity.'
}
$version = (Get-Content (Join-Path $repo 'desktop/release.json') -Raw | ConvertFrom-Json).version + '.0'
if ($identity.Version -cne $version) { throw 'Manifest version differs from desktop/release.json.' }

# Index scale/targetsize variants so Windows can select the correct tile resource.
$priConfig = Join-Path $root 'priconfig.xml'
& $makePri createconfig /cf $priConfig /dq en-US /o
if ($LASTEXITCODE -ne 0) { throw "MakePri createconfig failed ($LASTEXITCODE)." }
& $makePri new /pr $layout /cf $priConfig /of (Join-Path $layout 'resources.pri') /o
if ($LASTEXITCODE -ne 0) { throw "MakePri indexing failed ($LASTEXITCODE)." }

# MakeAppx performs schema and semantic validation. Keep validation enabled.
& $makeAppx pack /d $layout /p $output /o
if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed ($LASTEXITCODE)." }

$unpacked = Join-Path $root 'verified'
& $makeAppx unpack /p $output /d $unpacked /o
if ($LASTEXITCODE -ne 0) { throw "MSIX unpack verification failed ($LASTEXITCODE)." }
foreach ($source in Get-ChildItem $layout -File -Recurse) {
    $file = $source.FullName.Substring($layout.Length + 1)
    $expected = Get-Sha256 (Join-Path $layout $file)
    $actual = Get-Sha256 (Join-Path $unpacked $file)
    if ($actual -ne $expected) { throw "Packaged file differs: $file" }
}
& node (Join-Path $repo 'scripts/verify-windows-icon.mjs') (Join-Path $unpacked 'app/MamboOJ-Utilities-win-x64.exe')
if ($LASTEXITCODE -ne 0) { throw 'Unpacked MSIX executable icon verification failed.' }
$hash = Get-Sha256 $output
"$hash  MamboOJ-Utilities-win-x64.msix" | Set-Content (Join-Path $root 'SHA256SUMS.txt') -Encoding ascii
Write-Host "Store submission package ready: $output"
Write-Host 'Microsoft Store signs the uploaded package. Local installation requires a development signature.'
