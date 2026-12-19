[CmdletBinding()]
param([ValidateSet('support-center', 'user-last-seen', 'discord-notifications', 'auth-discord', 'auth-google')][string]$Plugin = 'support-center', [string]$RepositoryRoot = '', [switch]$VerifyOnly)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ([string]::IsNullOrWhiteSpace($RepositoryRoot)) { $RepositoryRoot = Split-Path $PSScriptRoot -Parent }
& node (Join-Path $RepositoryRoot 'scripts/native-plugin.cjs') verify --plugin $Plugin
if ($LASTEXITCODE -ne 0) { throw 'Native source verification failed.' }
$sourceRoot = (Resolve-Path -LiteralPath (Join-Path $RepositoryRoot ('integrations/' + $Plugin))).Path
$manifest = Get-Content -LiteralPath (Join-Path $sourceRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$dist = Join-Path $RepositoryRoot 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$destination = Join-Path $dist ('{0}-{1}-source.zip' -f $manifest.id, $manifest.version)
if (-not $VerifyOnly -and ((Test-Path -LiteralPath $destination) -or (Test-Path -LiteralPath ($destination + '.sha256')))) { throw 'Refusing to overwrite an existing source archive or checksum.' }
if ($VerifyOnly -and (-not (Test-Path -LiteralPath $destination) -or -not (Test-Path -LiteralPath ($destination + '.sha256')))) { throw 'Archive and checksum are required for verification.' }
Add-Type -AssemblyName System.IO.Compression
if (-not $VerifyOnly) {
$stream = [IO.File]::Open($destination, [IO.FileMode]::CreateNew)
$archive = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in (Get-ChildItem -LiteralPath $sourceRoot -Recurse -File | Sort-Object FullName)) {
        $relative = $file.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/')
        $entry = $archive.CreateEntry($relative, [IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]::new(1980, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
        $inputStream = [IO.File]::OpenRead($file.FullName)
        $outputStream = $entry.Open()
        try { $inputStream.CopyTo($outputStream) } finally { $inputStream.Dispose(); $outputStream.Dispose() }
    }
} finally { $archive.Dispose(); $stream.Dispose() }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveCheck = [IO.Compression.ZipFile]::OpenRead($destination)
try {
    $expectedEntries = @(Get-ChildItem -LiteralPath $sourceRoot -Recurse -File | ForEach-Object { $_.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/') } | Sort-Object)
    $actualEntries = @($archiveCheck.Entries | ForEach-Object { $_.FullName } | Sort-Object)
    if ($expectedEntries.Count -ne $actualEntries.Count -or @(Compare-Object $expectedEntries $actualEntries -CaseSensitive).Count -ne 0) { throw 'Archive entries differ from the explicit source package.' }
    foreach ($item in $archiveCheck.Entries) {
        $sourcePath = Join-Path $sourceRoot $item.FullName
        if ($item.Length -gt (2 * (Get-Item -LiteralPath $sourcePath).Length + 16) -or $item.Length -gt 64MB) { throw "Archive entry length mismatch: $($item.FullName)" }
        $reader = $item.Open()
        $memory = New-Object IO.MemoryStream
        try {
            $reader.CopyTo($memory)
            $sha = [Security.Cryptography.SHA256]::Create()
            try {
                $canonical = [Text.Encoding]::UTF8.GetBytes([Text.Encoding]::UTF8.GetString($memory.ToArray()).Replace("`r`n", "`n"))
                $entryHash = [BitConverter]::ToString($sha.ComputeHash($canonical)).Replace('-', '').ToLowerInvariant()
                $canonicalSource = [Text.Encoding]::UTF8.GetBytes([Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes($sourcePath)).Replace("`r`n", "`n"))
                $sourceHash = [BitConverter]::ToString($sha.ComputeHash($canonicalSource)).Replace('-', '').ToLowerInvariant()
            } finally { $sha.Dispose() }
        } finally { $reader.Dispose(); $memory.Dispose() }
        if ($entryHash -cne $sourceHash) { throw "Archive integrity mismatch: $($item.FullName)" }
    }
} finally { $archiveCheck.Dispose() }
$hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
if ($VerifyOnly) {
    if ((Get-Content -LiteralPath ($destination + '.sha256') -Raw).Trim() -cne $hash) { throw 'Published archive checksum mismatch.' }
} else {
    $checksumStream = [IO.File]::Open($destination + '.sha256', [IO.FileMode]::CreateNew)
    try { $checksumBytes = [Text.Encoding]::UTF8.GetBytes($hash + [Environment]::NewLine); $checksumStream.Write($checksumBytes, 0, $checksumBytes.Length) } finally { $checksumStream.Dispose() }
}
& node (Join-Path $RepositoryRoot 'scripts/native-plugin.cjs') verify --plugin $Plugin
if ($LASTEXITCODE -ne 0) { throw 'Source package changed during archive verification.' }
Write-Host "Source archive: $destination"
Write-Host "SHA-256: $hash"
Write-Host 'This is a reviewed source package, not a Marketplace ZIP installer.'
