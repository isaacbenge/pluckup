param([string]$BuildDirectory = 'dist/itch')
$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$buildRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot $BuildDirectory))
$prefix = $projectRoot.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
if (-not $buildRoot.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Build output must be inside this project: $buildRoot"
}
$manifest = Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json
if ($manifest.name -notmatch '^[a-z0-9]+(-[a-z0-9]+)*$') { throw 'Expected a lowercase project slug in package.json name' }
$zipPath = Join-Path $projectRoot "$($manifest.name)-itch.zip"
$temporaryZip = Join-Path $projectRoot "$($manifest.name)-$([Guid]::NewGuid().ToString('N')).tmp.zip"
Push-Location -LiteralPath $projectRoot
try {
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Static build failed' }
  if (-not (Test-Path -LiteralPath (Join-Path $buildRoot 'index.html') -PathType Leaf)) { throw 'Missing root index.html' }
  # Enumerate explicitly so linked folders are rejected before traversal.
  $directories = [System.Collections.Generic.Stack[string]]::new()
  $files = [System.Collections.Generic.List[object]]::new()
  $directories.Push($buildRoot)
  while ($directories.Count -gt 0) {
    $directory = $directories.Pop()
    if ((Get-Item -LiteralPath $directory -Force).Attributes -band [System.IO.FileAttributes]::ReparsePoint) { throw "Linked build directory: $directory" }
    foreach ($item in Get-ChildItem -LiteralPath $directory -Force) {
      if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { throw "Linked build input: $($item.FullName)" }
      if ($item.PSIsContainer) { $directories.Push($item.FullName); continue }
      $name = $item.FullName.Substring($buildRoot.TrimEnd('\', '/').Length + 1).Replace('\', '/')
      if ($name.Length -gt 240 -or $item.Length -gt 200000000) { throw "itch file limit exceeded: $name" }
      if ($name -match '(^|/)(\.git|\.env[^/]*|node_modules|tools|test|tests|__tests__)(/|$)|(^|/)(package(-lock)?\.json|AGENTS\.md)$|\.(test|spec)\.[cm]?js$') { throw "Development file in runtime build: $name" }
      $files.Add([pscustomobject]@{ Name = $name; Path = $item.FullName; Length = $item.Length })
    }
  }
  if ($files.Count -gt 1000 -or ($files | Measure-Object -Property Length -Sum).Sum -gt 500000000) { throw 'itch archive limits exceeded' }
  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [System.IO.Compression.ZipFile]::Open($temporaryZip, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in $files) {
      [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.Path, $file.Name, [System.IO.Compression.CompressionLevel]::Optimal)
    }
  } finally { $archive.Dispose() }
  $archive = [System.IO.Compression.ZipFile]::OpenRead($temporaryZip)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $expected = @{}
    foreach ($file in $files) { $expected[$file.Name] = $file }
    if ($archive.Entries.Count -ne $files.Count -or -not ($archive.Entries.FullName -ccontains 'index.html')) { throw 'Incomplete ZIP or missing root entry point' }
    $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
    foreach ($entry in $archive.Entries) {
      $name = $entry.FullName
      if ($name.StartsWith('/') -or $name.Contains('\') -or $name.Contains(':') -or $name.Split('/') -contains '..' -or -not $seen.Add($name) -or -not $expected.ContainsKey($name)) { throw "Invalid ZIP path: $name" }
      $stream = $entry.Open()
      try { $actualHash = [BitConverter]::ToString($sha.ComputeHash($stream)) } finally { $stream.Dispose() }
      $builtStream = [System.IO.File]::OpenRead($expected[$name].Path)
      try { $expectedHash = [BitConverter]::ToString($sha.ComputeHash($builtStream)) } finally { $builtStream.Dispose() }
      if ($actualHash -ne $expectedHash) { throw "ZIP bytes differ: $name" }
    }
  } finally { $sha.Dispose(); $archive.Dispose() }
  Move-Item -LiteralPath $temporaryZip -Destination $zipPath -Force
  Write-Output "Verified $($files.Count) files. Created $zipPath"
} finally {
  if (Test-Path -LiteralPath $temporaryZip) { Remove-Item -LiteralPath $temporaryZip -Force }
  Pop-Location
}
