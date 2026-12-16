[CmdletBinding()]
param(
    [Parameter()]
    [ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')]
    [string]$Language = 'german',
    [switch]$VerifyOnly
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$pluginRoot = Join-Path $repoRoot "languages\$Language"
$manifestPath = Join-Path $pluginRoot 'manifest.json'
$distPath = Join-Path $repoRoot 'dist'

if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
    throw "Manifest not found: $manifestPath"
}

Write-Host "Building language plugin: $Language"

$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 |
ConvertFrom-Json

if ($manifest.schemaVersion -ne 1) {
    throw 'Unsupported manifest schemaVersion.'
}

if ($manifest.type -ne 'language') {
    throw 'Plugin type must be language.'
}

if ([string]::IsNullOrWhiteSpace($manifest.id)) {
    throw 'Plugin ID is missing.'
}

if ($manifest.id -cnotmatch '^tyravex\.language\.[a-z0-9.-]+$') {
    throw "Invalid language plugin ID: $($manifest.id)"
}

if ($manifest.version -notmatch '^\d+\.\d+\.\d+$') {
    throw "Invalid plugin version: $($manifest.version)"
}

# Compatibility describes the host API; language coverage is checked against the versioned English reference.
$compatibilityProperty = $manifest.PSObject.Properties['compatibility']
if ($null -ne $compatibilityProperty) {
    $compatibility = $compatibilityProperty.Value
    if ($null -eq $compatibility -or $compatibility -isnot [pscustomobject] -or
        (@($compatibility.PSObject.Properties.Name | Sort-Object) -join ',') -cne 'minimumPanelVersion,pluginApiVersion' -or
        ($compatibility.pluginApiVersion -isnot [int] -and $compatibility.pluginApiVersion -isnot [long]) -or
        $compatibility.pluginApiVersion -lt 1 -or $compatibility.pluginApiVersion -gt 1000 -or
        $compatibility.minimumPanelVersion -isnot [string] -or
        $compatibility.minimumPanelVersion -cnotmatch '^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$') {
        throw 'Invalid plugin compatibility declaration.'
    }
}

# The plugin owns all display text. Top-level fields are the English fallback.
$presentation = $manifest.PSObject.Properties['presentation']
if ($null -eq $presentation -or $manifest.presentation.defaultLanguage -cne 'en' -or
    (@($manifest.presentation.locales.PSObject.Properties.Name | Sort-Object) -join ',') -cne 'de,en,pl') {
    throw 'Plugin presentation must declare English fallback and EN/PL/DE locales.'
}
foreach ($locale in $manifest.presentation.locales.PSObject.Properties) {
    if ((@($locale.Value.PSObject.Properties.Name | Sort-Object) -join ',') -cne 'description,name') {
        throw "Presentation fields differ: $($locale.Name)"
    }
    foreach ($field in @('name', 'description')) {
        $text = $locale.Value.$field
        $limit = if ($field -eq 'name') { 120 } else { 1000 }
        if ($text -isnot [string] -or [string]::IsNullOrWhiteSpace($text) -or
            $text -cne $text.Trim() -or $text.Length -gt $limit -or
            $text -match '[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufffd]') {
            throw "Invalid presentation $field : $($locale.Name)"
        }
        $actualPlaceholders = @([regex]::Matches($text, '\{\{[^}]+\}\}') | ForEach-Object { $_.Value } | Sort-Object)
        $expectedPlaceholders = @([regex]::Matches($manifest.presentation.locales.en.$field, '\{\{[^}]+\}\}') | ForEach-Object { $_.Value } | Sort-Object)
        if (($actualPlaceholders -join '|') -cne ($expectedPlaceholders -join '|')) {
            throw "Presentation placeholders differ: $($locale.Name)/$field"
        }
    }
}
if ($manifest.name -cne $manifest.presentation.locales.en.name -or
    $manifest.description -cne $manifest.presentation.locales.en.description) {
    throw 'Manifest name and description must use the plugin English fallback.'
}

if ([string]::IsNullOrWhiteSpace($manifest.language.code)) {
    throw 'Language code is missing.'
}

if ([string]::IsNullOrWhiteSpace($manifest.language.name)) {
    throw 'Language name is missing.'
}

if ([string]::IsNullOrWhiteSpace($manifest.language.nativeName)) {
    throw 'Language nativeName is missing.'
}

if ($manifest.translations.namespace -ne 'translation') {
    throw 'Expected translations namespace: translation.'
}

$translationFiles = @($manifest.translations.files)

if ($translationFiles.Count -eq 0) {
    throw 'Manifest does not declare translation files.'
}

$duplicateFiles = @(
    $translationFiles |
    Group-Object -CaseSensitive |
    Where-Object { $_.Count -gt 1 }
)

if ($duplicateFiles.Count -gt 0) {
    throw 'Manifest contains duplicate translation files.'
}

# Match the host translation schema and aggregate budgets before creating any archive.
$translationBudget = @{ Entries = 0; Bytes = 0 }
function Assert-LanguageResource {
    param([object]$Value, [int]$Depth = 0)
    if ($Depth -gt 20 -or $null -eq $Value -or $Value -isnot [pscustomobject]) {
        throw 'Language resources require nested objects and string leaves; arrays are not supported.'
    }
    foreach ($property in $Value.PSObject.Properties) {
        if ([string]::IsNullOrEmpty($property.Name) -or $property.Name -cin @('__proto__', 'constructor', 'prototype')) { throw 'Invalid translation key.' }
        $translationBudget.Entries++
        $translationBudget.Bytes += [Text.Encoding]::UTF8.GetByteCount($property.Name)
        if ($property.Value -is [string]) {
            if ($property.Value.Length -gt 10000) { throw 'Translation value exceeds the host limit.' }
            $translationBudget.Bytes += [Text.Encoding]::UTF8.GetByteCount($property.Value)
        } else {
            Assert-LanguageResource -Value $property.Value -Depth ($Depth + 1)
        }
        if ($translationBudget.Entries -gt 10000 -or $translationBudget.Bytes -gt 1MB) { throw 'Combined translations exceed host limits.' }
    }
}

$expectedEntries = @('manifest.json')

foreach ($relativeFile in $translationFiles) {
    if ($relativeFile -cnotmatch '^\./locales/[A-Za-z0-9._-]+\.json$') {
        throw "Invalid translation file path: $relativeFile"
    }

    $entryName = $relativeFile.Substring(2)
    $fullPath = Join-Path $pluginRoot (
        $entryName.Replace('/', [IO.Path]::DirectorySeparatorChar)
    )

    if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        throw "Translation file missing: $relativeFile"
    }

    try {
        $resource = Get-Content -LiteralPath $fullPath -Raw -Encoding UTF8 |
        ConvertFrom-Json -ErrorAction Stop
        Assert-LanguageResource -Value $resource
    }
    catch {
        throw "Invalid JSON in $relativeFile : $_"
    }

    $expectedEntries += $entryName
    Write-Host "OK: $entryName"
}

$actualLocaleFiles = @(
    Get-ChildItem -LiteralPath (Join-Path $pluginRoot 'locales') `
        -File -Filter '*.json' |
    ForEach-Object { "locales/$($_.Name)" }
)

$unexpectedFiles = @(
    $actualLocaleFiles |
    Where-Object { $_ -cnotin $expectedEntries }
)

if ($unexpectedFiles.Count -gt 0) {
    throw "Unlisted locale files: $($unexpectedFiles -join ', ')"
}

New-Item -ItemType Directory -Force -Path $distPath |
Out-Null

$archiveName = "$($manifest.id)-$($manifest.version).zip"
$archivePath = Join-Path $distPath $archiveName
if (-not $VerifyOnly -and ((Test-Path -LiteralPath $archivePath) -or (Test-Path -LiteralPath ($archivePath + '.sha256')))) {
    throw 'Refusing to overwrite an existing plugin archive or checksum.'
}
if ($VerifyOnly -and -not (Test-Path -LiteralPath $archivePath -PathType Leaf)) {
    throw 'An existing plugin archive is required for VerifyOnly.'
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$tempArchivePath = Join-Path $distPath (
    "$archiveName.$([guid]::NewGuid().ToString('N')).tmp"
)

try {
    if (-not $VerifyOnly) {
    $fileStream = [IO.File]::Open(
        $tempArchivePath,
        [IO.FileMode]::CreateNew
    )

    try {
        # The panel requires explicit UTF-8 filename flags, including ASCII paths.
        $archive = [IO.Compression.ZipArchive]::new(
            $fileStream,
            [IO.Compression.ZipArchiveMode]::Create,
            $true,
            [Text.Encoding]::UTF8
        )

        try {
            foreach ($entryName in $expectedEntries) {
                $sourcePath = Join-Path $pluginRoot (
                    $entryName.Replace(
                        '/',
                        [IO.Path]::DirectorySeparatorChar
                    )
                )

                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                    $archive,
                    $sourcePath,
                    $entryName,
                    [IO.Compression.CompressionLevel]::Optimal
                ) | Out-Null
            }
        }
        finally {
            $archive.Dispose()
        }
    }
    finally {
        $fileStream.Dispose()
    }
    }

    $verifyArchive = [IO.Compression.ZipFile]::OpenRead(
        $(if ($VerifyOnly) { $archivePath } else { $tempArchivePath })
    )

    try {
        $actualEntries = @(
            $verifyArchive.Entries |
            ForEach-Object { $_.FullName }
        )

        $missingEntries = @(
            $expectedEntries |
            Where-Object { $_ -cnotin $actualEntries }
        )

        $extraEntries = @(
            $actualEntries |
            Where-Object { $_ -cnotin $expectedEntries }
        )

        if ($missingEntries.Count -gt 0 -or $extraEntries.Count -gt 0) {
            throw 'Archive contents do not match the manifest.'
        }

        if ($actualEntries.Count -ne $expectedEntries.Count) {
            throw 'Archive entry count mismatch.'
        }
        foreach ($entryName in $expectedEntries) {
            $entry = $verifyArchive.GetEntry($entryName)
            $sourcePath = Join-Path $pluginRoot $entryName
            if ($entry.Length -ne (Get-Item -LiteralPath $sourcePath).Length -or $entry.Length -gt 16MB) {
                throw "Archive entry length mismatch: $entryName"
            }
            $inputStream = $entry.Open()
            $sha = [Security.Cryptography.SHA256]::Create()
            try {
                $entryHash = [BitConverter]::ToString($sha.ComputeHash($inputStream))
                $sourceHash = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($sourcePath)))
            } finally { $inputStream.Dispose(); $sha.Dispose() }
            if ($entryHash -cne $sourceHash) { throw "Archive content differs: $entryName" }
        }
    }
    finally {
        $verifyArchive.Dispose()
    }

    if (-not $VerifyOnly) { [IO.File]::Move($tempArchivePath, $archivePath) }
    $hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($VerifyOnly) {
        if (Test-Path -LiteralPath ($archivePath + '.sha256')) {
            if ((Get-Content -LiteralPath ($archivePath + '.sha256') -Raw).Trim() -cne $hash) { throw 'Archive checksum differs.' }
        }
    } else {
        $checksumStream = [IO.File]::Open($archivePath + '.sha256', [IO.FileMode]::CreateNew)
        try { $bytes = [Text.Encoding]::UTF8.GetBytes($hash + [Environment]::NewLine); $checksumStream.Write($bytes, 0, $bytes.Length) } finally { $checksumStream.Dispose() }
    }
}
finally {
    if (Test-Path -LiteralPath $tempArchivePath) {
        Remove-Item -LiteralPath $tempArchivePath -Force
    }
}

Write-Host ''
Write-Host 'BUILD SUCCESSFUL' -ForegroundColor Green
Write-Host "Plugin: $($manifest.id)"
Write-Host "Version: $($manifest.version)"
Write-Host "Language: $($manifest.language.code)"
Write-Host "Translation files: $($translationFiles.Count)"
Write-Host "Archive: $archivePath"
