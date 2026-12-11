[CmdletBinding()]
param([string]$RepositoryRoot = (Split-Path $PSScriptRoot -Parent), [switch]$IfPresent)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression.FileSystem
$utf8 = [Text.UTF8Encoding]::new($false, $true)
function Get-Digest([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() } finally { $sha.Dispose() }
}
function Get-EntryBytes($Entry) {
    if ($Entry.Length -gt 64MB) { throw 'Historical archive entry is too large.' }
    $stream = $Entry.Open()
    $memory = [IO.MemoryStream]::new()
    try { $stream.CopyTo($memory); return ,$memory.ToArray() } finally { $stream.Dispose(); $memory.Dispose() }
}
$known = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'historical-artifacts.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($known.schemaVersion -ne 1 -or $known.archives.Count -lt 1) { throw 'Invalid historical artifact inventory.' }
foreach ($artifact in $known.archives) {
    if ($artifact.path -cnotmatch '^dist/tyravex\.[a-z0-9.-]+-\d+\.\d+\.\d+(?:-source)?\.zip$' -or $artifact.sha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid historical artifact path or digest.' }
    $file = Join-Path $RepositoryRoot $artifact.path
    if ($IfPresent -and -not (Test-Path -LiteralPath $file -PathType Leaf)) {
        Write-Host "SKIP: $($artifact.path) is not present in this source-only checkout."
        continue
    }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -cne $artifact.sha256) { throw "Historical archive changed: $($artifact.path)" }
    $archive = [IO.Compression.ZipFile]::OpenRead($file)
    try {
        $entries = @{}
        foreach ($entry in $archive.Entries) {
            if ($entry.FullName -match '\\|(^|/)\.\.?(/|$)|^/|:' -or $entries.ContainsKey($entry.FullName)) { throw 'Unsafe or duplicate historical archive entry.' }
            $entries[$entry.FullName] = $entry
        }
        if (-not $entries.ContainsKey('manifest.json')) { throw 'Historical manifest is missing.' }
        $manifest = $utf8.GetString((Get-EntryBytes $entries['manifest.json'])).TrimStart([char]0xfeff) | ConvertFrom-Json
        $suffix = if ($artifact.path.EndsWith('-source.zip')) { '-source' } else { '' }
        if ($manifest.schemaVersion -ne 1 -or "dist/$($manifest.id)-$($manifest.version)$suffix.zip" -cne $artifact.path) { throw 'Historical manifest identity differs from archive.' }
        if ($suffix) {
            $lock = $utf8.GetString((Get-EntryBytes $entries['source-lock.json'])).TrimStart([char]0xfeff) | ConvertFrom-Json
            if ($lock.schemaVersion -ne 1 -or $lock.pluginId -cne $manifest.id -or $lock.version -cne $manifest.version) { throw 'Historical source lock identity differs.' }
            $inventory = ConvertTo-Json -InputObject @($lock.files) -Depth 20 -Compress
            if ((Get-Digest $utf8.GetBytes($inventory)) -cne $lock.snapshotSha256) { throw 'Historical source lock inventory changed.' }
            $expected = @('manifest.json', 'source-lock.json', 'README.md', 'LICENSE', 'docs/implementation.md') + @($lock.files | ForEach-Object { 'panel/' + $_.path })
            foreach ($source in $lock.files) {
                $entryPath = 'panel/' + $source.path
                if (-not $entries.ContainsKey($entryPath)) { throw "Missing historical source: $entryPath" }
                $canonical = $utf8.GetString((Get-EntryBytes $entries[$entryPath])).Replace("`r`n", "`n")
                if ((Get-Digest $utf8.GetBytes($canonical)) -cne $source.sha256) { throw "Historical source checksum differs: $entryPath" }
            }
            $sidecar = ($file + '.sha256')
            if ((Get-Content -LiteralPath $sidecar -Raw).Trim() -cne $artifact.sha256) { throw 'Historical checksum sidecar changed.' }
        } else {
            $expected = @('manifest.json') + @($manifest.translations.files | ForEach-Object {
                if ($_ -cnotmatch '^\./locales/[A-Za-z0-9._-]+\.json$') { throw 'Unsafe historical translation path.' }
                $_.Substring(2)
            })
            foreach ($entryPath in $expected) {
                if (-not $entries.ContainsKey($entryPath)) { throw "Missing historical translation: $entryPath" }
                $null = $utf8.GetString((Get-EntryBytes $entries[$entryPath])).TrimStart([char]0xfeff) | ConvertFrom-Json
            }
        }
        if ($entries.Count -ne $expected.Count -or @(Compare-Object @($entries.Keys | Sort-Object) @($expected | Sort-Object) -CaseSensitive).Count -ne 0) { throw 'Historical archive inventory differs.' }
        Write-Host "PASS: $($artifact.path), immutable SHA-256 and its own historical manifest/source inventory"
    } finally { $archive.Dispose() }
}
