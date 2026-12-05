param([Parameter(Mandatory)][string]$PackagePath)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Import-Module (Join-Path $PSScriptRoot '../scripts/store/UtilitiesStore.psm1') -Force

function Assert-Fails([scriptblock]$Run, [string]$Message) {
    try {
        & $Run | Out-Null
    } catch {
        if ($_.Exception.Message -notlike ('*' + $Message + '*')) { throw }
        return
    }
    throw "Expected failure containing '$Message'."
}

# Rewrite a copy only to exercise the manifest checks with a matching SHA-256.
function Change-Manifest([string]$Path, [string]$Attribute, [string]$Replacement) {
    $zip = [IO.Compression.ZipFile]::Open($Path, [IO.Compression.ZipArchiveMode]::Update)
    try {
        $entry = $zip.GetEntry('AppxManifest.xml')
        $reader = [IO.StreamReader]::new($entry.Open())
        try { $xml = $reader.ReadToEnd() } finally { $reader.Dispose() }
        $pattern = [regex]::new('\b' + $Attribute + '="[^"]+"')
        $changed = $pattern.Replace($xml, ($Attribute + '="' + $Replacement + '"'), 1)
        if ($changed -ceq $xml) { throw "Cannot modify $Attribute in the test package." }
        $entry.Delete()
        $writer = [IO.StreamWriter]::new($zip.CreateEntry('AppxManifest.xml').Open())
        try { $writer.Write($changed) } finally { $writer.Dispose() }
    } finally {
        $zip.Dispose()
    }
}

$inputPackage = (Get-Item -LiteralPath $PackagePath).FullName
$appVersion = (Get-Content (Join-Path $PSScriptRoot '../desktop/release.json') -Raw | ConvertFrom-Json).version
$root = Join-Path ([IO.Path]::GetTempPath()) ('mambooj-store-test-' + [guid]::NewGuid())
$packageName = Split-Path $inputPackage -Leaf
$folder = Join-Path $root 'artifact/build/msix'
$package = Join-Path $folder $packageName
$sum = Join-Path $folder 'SHA256SUMS.txt'
$uploader = Join-Path $root 'StoreUploader'
[IO.Directory]::CreateDirectory($folder) | Out-Null
[IO.Directory]::CreateDirectory($uploader) | Out-Null
try {
    Copy-Item -LiteralPath $inputPackage -Destination $package
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package).Hash.ToLowerInvariant()
    Set-Content -LiteralPath $sum -Value "$hash  $packageName" -Encoding ascii
    $params = @{
        ArtifactDirectory = Join-Path $root 'artifact'
        ExpectedSha256 = $hash
        Version = $appVersion
        SourceCommit = ('a' * 40)
        BuildRunId = '123'
        ArtifactId = '456'
        StoreUploader = $uploader
        DryRun = $true
    }
    $first = Initialize-UtilitiesStorePackage @params
    $second = Initialize-UtilitiesStorePackage @params
    if ($first.Status -ne 'prepared' -or $second.Status -ne 'already-prepared' -or $first.Path -cne $second.Path) {
        throw 'Valid package should be staged exactly once.'
    }
    $prepared = Get-Content -LiteralPath (Join-Path $first.Path 'preparation.json') -Raw | ConvertFrom-Json
    if ($prepared.productId -cne '9P2G1TVC1ZPX' -or $prepared.packageVersion -cne ($appVersion + '.0') -or
        $prepared.sha256 -cne $hash -or $prepared.artifactId -cne '456' -or -not $prepared.dryRun -or
        (Test-Path -LiteralPath (Join-Path $uploader 'prepared'))) {
        throw 'Dry-run metadata or directory isolation is wrong.'
    }
    $params.ExpectedSha256 = ('0' * 64)
    Assert-Fails { Initialize-UtilitiesStorePackage @params } 'SHA-256'
    $cases = @(
        @{ Attribute = 'Name'; Replacement = 'Other.Utilities'; Message = 'Identity Name' }
        @{ Attribute = 'Publisher'; Replacement = 'CN=Other'; Message = 'Publisher' }
        @{ Attribute = 'Version'; Replacement = '65535.0.0.0'; Message = 'MSIX Version' }
        @{ Attribute = 'ProcessorArchitecture'; Replacement = 'arm64'; Message = 'architecture' }
    )
    foreach ($case in $cases) {
        Copy-Item -LiteralPath $inputPackage -Destination $package -Force
        Change-Manifest $package $case.Attribute $case.Replacement
        $badHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package).Hash.ToLowerInvariant()
        $params.ExpectedSha256 = $badHash
        Set-Content -LiteralPath $sum -Value "$badHash  $packageName" -Encoding ascii
        Assert-Fails { Initialize-UtilitiesStorePackage @params } $case.Message
    }
    Write-Host 'Store preparation passed checksum, identity, publisher, version, architecture and duplicate checks.'
} finally {
    Remove-Item -LiteralPath $root -Recurse -Force
}
