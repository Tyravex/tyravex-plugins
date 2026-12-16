param(
    [string]$RepositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path,
    [string]$ReleaseBaseUrl = 'https://github.com/Tyravex/tyravex-plugins/releases/download'
)

$ErrorActionPreference = 'Stop'
$manifestPath = Join-Path $RepositoryRoot 'languages/german/manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.id -ne 'tyravex.language.german' -or $manifest.type -ne 'language') {
    throw 'Unexpected German plugin manifest.'
}
if (@($manifest.translations.files).Count -eq 0) {
    throw 'German plugin must declare translation files.'
}
foreach ($relative in $manifest.translations.files) {
    if ($relative -notmatch '^\./locales/[A-Za-z0-9_-]+\.json$') { throw "Invalid translation path: $relative" }
    $path = Join-Path $RepositoryRoot ('languages/german/' + $relative.Substring(2))
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing translation file: $path" }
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

$zipName = '{0}-{1}.zip' -f $manifest.id, $manifest.version
$zipPath = Join-Path $RepositoryRoot ('dist/' + $zipName)
if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) {
    throw "ZIP not found: $zipPath. First run .\scripts\build-language-plugin.ps1 -Language german"
}
# Publication metadata must describe these exact built bytes, not a later edit.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
try {
    $entries = @($archive.Entries | Where-Object { $_.FullName -ceq 'manifest.json' })
    if ($entries.Count -ne 1 -or $entries[0].Length -gt 1MB) { throw 'Invalid built manifest entry.' }
    $reader = [IO.StreamReader]::new($entries[0].Open(), [Text.Encoding]::UTF8, $true)
    try { $built = $reader.ReadToEnd() | ConvertFrom-Json -ErrorAction Stop } finally { $reader.Dispose() }
    if (($built | ConvertTo-Json -Depth 50 -Compress) -cne ($manifest | ConvertTo-Json -Depth 50 -Compress)) {
        throw 'Source manifest changed after building; registry generation is refused.'
    }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$tag = '{0}-v{1}' -f $manifest.id, $manifest.version
$url = '{0}/{1}/{2}' -f $ReleaseBaseUrl.TrimEnd('/'), $tag, $zipName
$registry = [ordered]@{
    schemaVersion = 1
    plugins       = @(
        [ordered]@{
            id          = $manifest.id
            name        = $manifest.name
            description = $manifest.description
            presentation = $manifest.presentation
            type        = $manifest.type
            version     = $manifest.version
            downloadUrl = $url
            sha256      = $hash
            category    = 'languages'
            source      = 'official'
        }
    )
}
# Preserve the declaration from the exact packaged manifest; never infer compatibility from the plugin name.
if ($null -ne $manifest.PSObject.Properties['compatibility']) {
    $registry.plugins[0]['compatibility'] = $manifest.compatibility
}
$json = $registry | ConvertTo-Json -Depth 8
$target = Join-Path $RepositoryRoot 'registry.json'
[System.IO.File]::WriteAllText($target, $json + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Registry written: $target"
Write-Host "SHA-256: $hash"
Write-Host "Release asset URL: $url"
Write-Warning 'The URL is only valid after the GitHub Release and ZIP asset have been published.'
