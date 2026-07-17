# Packages the game into dist/star-breaker.zip for itch.io upload.
# Uses .NET ZipArchive directly: Windows PowerShell 5.1's Compress-Archive
# writes BACKSLASH entry paths (src\main.js) — itch.io's unzipper can't
# resolve those and every script 404s (black screen on load).
$root = $PSScriptRoot
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "star-breaker.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$files = @(Get-Item (Join-Path $root "index.html"))
foreach ($dir in "lib", "src", "assets") {
  $p = Join-Path $root $dir
  if (Test-Path $p) { $files += Get-ChildItem -Recurse -File $p }
}

$archive = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  foreach ($f in $files) {
    $entry = $f.FullName.Substring($root.Length + 1) -replace '\\', '/'
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $f.FullName, $entry)
  }
} finally {
  $archive.Dispose()
}
Write-Host "OK -> $zip ($($files.Count) files)"
