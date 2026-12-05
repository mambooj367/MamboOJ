$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

Add-Type -AssemblyName System.IO.Compression.FileSystem

$productId = '9P2G1TVC1ZPX'
$packageName = 'MamboOJ-Utilities-win-x64.msix'
$identityName = 'MamboOJ.MamboOJUtilities'
$publisher = 'CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834'
$manifestNamespace = 'http://schemas.microsoft.com/appx/manifest/foundation/windows10'

function Get-PackageHash([string]$Path) {
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLowerInvariant()
}

function Assert-PackageIdentity([string]$Path, [string]$Version) {
    $archive = [IO.Compression.ZipFile]::OpenRead($Path)
    try {
        $entries = @($archive.Entries | Where-Object { $_.FullName -ieq 'AppxManifest.xml' })
        if ($entries.Count -ne 1 -or $entries[0].FullName -cne 'AppxManifest.xml' -or $entries[0].Length -gt 262144) {
            throw 'The MSIX must contain one root AppxManifest.xml no larger than 256 KiB.'
        }
        $settings = [Xml.XmlReaderSettings]::new()
        $settings.DtdProcessing = [Xml.DtdProcessing]::Prohibit
        $settings.XmlResolver = $null
        $settings.MaxCharactersInDocument = 262144
        $manifest = [Xml.XmlDocument]::new()
        $manifest.XmlResolver = $null
        $stream = $entries[0].Open()
        try {
            $reader = [Xml.XmlReader]::Create($stream, $settings)
            try { $manifest.Load($reader) } finally { $reader.Dispose() }
        } finally {
            $stream.Dispose()
        }
        $ns = [Xml.XmlNamespaceManager]::new($manifest.NameTable)
        $ns.AddNamespace('p', $manifestNamespace)
        $identities = $manifest.SelectNodes('/p:Package/p:Identity', $ns)
        if ($identities.Count -ne 1) { throw 'Invalid MSIX package identity.' }
        $identity = $identities[0]
        if ($identity.GetAttribute('Name') -cne $identityName) { throw 'MSIX Identity Name does not match MamboOJ Utilities.' }
        if ($identity.GetAttribute('Publisher') -cne $publisher) { throw 'MSIX Publisher does not match the reserved Store publisher.' }
        if ($identity.GetAttribute('Version') -cne $Version) { throw "MSIX Version does not match $Version." }
        if ($identity.GetAttribute('ProcessorArchitecture') -cne 'x64') { throw 'MSIX architecture must be x64.' }
    } finally {
        $archive.Dispose()
    }
}

function Initialize-UtilitiesStorePackage {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$ArtifactDirectory,
        [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{64}$')][string]$ExpectedSha256,
        [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]{0,4}\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$')][string]$Version,
        [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$SourceCommit,
        [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]*$')][string]$BuildRunId,
        [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]*$')][string]$ArtifactId,
        [Parameter(Mandatory)][string]$StoreUploader,
        [switch]$DryRun
    )

    $packageVersion = $Version + '.0'
    $parsedVersion = [version]$packageVersion
    if ($parsedVersion.Major -gt 65535 -or $parsedVersion.Minor -gt 65535 -or $parsedVersion.Build -gt 65535) {
        throw 'The MSIX version fields cannot exceed 65535.'
    }
    $artifact = Join-Path $ArtifactDirectory 'build/msix'
    $package = (Get-Item -LiteralPath (Join-Path $artifact $packageName)).FullName
    $checksumFile = Join-Path $artifact 'SHA256SUMS.txt'
    $expectedLine = $ExpectedSha256 + '  ' + $packageName
    if ((Get-Content -LiteralPath $checksumFile -Raw).TrimEnd() -cne $expectedLine -or
        (Get-PackageHash $package) -cne $ExpectedSha256) {
        throw 'The downloaded MSIX SHA-256 does not match the build.'
    }
    Assert-PackageIdentity $package $packageVersion

    try {
        $storeRoot = [IO.Directory]::CreateDirectory($StoreUploader)
    } catch {
        throw "StoreUploader is unavailable to the runner account at '$StoreUploader'. $($_.Exception.Message)"
    }
    $lane = if ($DryRun) { "dry-runs/$BuildRunId" } else { 'prepared' }
    $parent = Join-Path (Join-Path $storeRoot.FullName $lane) $productId
    $destination = Join-Path $parent $packageVersion
    if (Test-Path -LiteralPath $destination) {
        $record = Get-Content -LiteralPath (Join-Path $destination 'preparation.json') -Raw | ConvertFrom-Json
        if ($record.productId -cne $productId -or $record.packageVersion -cne $packageVersion -or
            $record.sourceCommit -cne $SourceCommit -or $record.dryRun -ne [bool]$DryRun -or
            $record.sha256 -cne (Get-PackageHash (Join-Path $destination $packageName))) {
            throw "Version $packageVersion already has a conflicting or damaged preparation record."
        }
        return [pscustomobject]@{ Status = 'already-prepared'; Path = $destination }
    }
    [IO.Directory]::CreateDirectory($parent) | Out-Null
    foreach ($directory in Get-ChildItem -LiteralPath $parent -Directory) {
        if ($directory.Name -match '^[0-9]+\.[0-9]+\.[0-9]+\.0$' -and [version]$directory.Name -gt $parsedVersion) {
            return [pscustomobject]@{ Status = 'superseded'; Path = $directory.FullName }
        }
    }

    # Write the complete handoff before atomically promoting its directory.
    $temp = Join-Path $parent ('.staging-' + [guid]::NewGuid())
    [IO.Directory]::CreateDirectory($temp) | Out-Null
    try {
        $copy = Join-Path $temp $packageName
        Copy-Item -LiteralPath $package -Destination $copy
        if ((Get-PackageHash $copy) -cne $ExpectedSha256) { throw 'The prepared copy failed SHA-256 verification.' }
        Set-Content -LiteralPath (Join-Path $temp 'SHA256SUMS.txt') -Value $expectedLine -Encoding ascii
        $record = [ordered]@{
            status = 'prepared'
            productId = $productId
            identityName = $identityName
            publisher = $publisher
            architecture = 'x64'
            version = $Version
            packageVersion = $packageVersion
            sourceCommit = $SourceCommit
            buildRunId = $BuildRunId
            artifactId = $ArtifactId
            package = $packageName
            sha256 = $ExpectedSha256
            dryRun = [bool]$DryRun
        }
        $json = ConvertTo-Json -InputObject $record
        [IO.File]::WriteAllText((Join-Path $temp 'preparation.json'), $json + [Environment]::NewLine)
        [IO.Directory]::Move($temp, $destination)
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
    }
    return [pscustomobject]@{ Status = 'prepared'; Path = $destination }
}

Export-ModuleMember -Function Initialize-UtilitiesStorePackage
