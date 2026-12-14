# Exercise the candidate updater with a disposable source and local release assets.
# Only GitHub requests are replaced. Use the real ZIP, CMD installer and SQLite helpers.
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'This integration test needs Windows CMD.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$fixture = Join-Path ([IO.Path]::GetTempPath()) ("jl-" + [guid]::NewGuid().ToString('N').Substring(0,12))
$original = Join-Path $fixture 'Original Journal'
$installed = Join-Path $fixture 'The-Journal-Lab-v1.0.2'
$sourceDb = Join-Path $original 'apps\web\data\journal.db'
$scriptFile = Join-Path $original 'Update-Journal.ps1'
$archive = Join-Path $fixture 'package.zip'
$previous = @{}
foreach ($name in 'JOURNAL_DATA_DIR','JOURNAL_BACKUP_DIR','NODE_PATH') {
  $previous[$name] = [Environment]::GetEnvironmentVariable($name)
}

function Invoke-RestMethod {
  @{draft=$false; prerelease=$false; tag_name='v1.0.2'; assets=@(@{name='The-Journal-Lab.zip'},@{name='The-Journal-Lab.zip.sha256'})}
}
function Invoke-WebRequest {
  param($OutFile)
  if ($OutFile.EndsWith('.zip')) { Copy-Item -LiteralPath $archive -Destination $OutFile }
  else {
    $digest = if ($badChecksum) { '0' * 64 } else { (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash }
    Set-Content -LiteralPath $OutFile -Value "$digest  The-Journal-Lab.zip" -Encoding ASCII
  }
}
function Assert-RejectedUpdate($reason) {
  try { & $scriptFile -ExpectedRevision v1.0.2; throw 'Unexpected update success' }
  catch { if (!$_.Exception.Message.StartsWith($reason)) { throw } }
  if (Test-Path -LiteralPath $installed) { throw 'Failed update blocked retry' }
  if (Get-ChildItem -LiteralPath $fixture -Force -Filter '.journal-stage-*') { throw 'Staging files left behind' }
}
function Assert-Database($file) {
  & node -e "const db = new (require('better-sqlite3'))(process.argv[1],{readonly:true,fileMustExist:true}); const assert=require('node:assert/strict'); assert.equal(db.pragma('integrity_check',{simple:true}),'ok'); assert.equal(db.prepare('SELECT amount FROM fixture').pluck().get(),42); db.close()" $file
  if ($LASTEXITCODE -ne 0) { throw 'Database verification failed' }
}

try {
  $env:JOURNAL_DATA_DIR = $null
  $env:JOURNAL_BACKUP_DIR = Join-Path $fixture 'private backups'
  $env:NODE_PATH = (Resolve-Path (Join-Path $PSScriptRoot '../apps/web/node_modules')).Path
  New-Item -ItemType Directory -Path (Split-Path $sourceDb) -Force | Out-Null
  Copy-Item (Join-Path $PSScriptRoot '../Update-Journal.ps1') $original
  Copy-Item (Join-Path $PSScriptRoot '../apps/web/upgrade-snapshot.cjs') (Join-Path $original 'apps/web')
  Set-Content (Join-Path $original 'JOURNAL_VERSION') 'v1.0.1'
  Set-Content (Join-Path (Split-Path $sourceDb) 'note.txt') 'ancillary fixture'
  & node -e "const db=new (require('better-sqlite3'))(process.argv[1]); db.exec('CREATE TABLE fixture(amount INTEGER); INSERT INTO fixture VALUES (42)'); db.close()" $sourceDb
  if ($LASTEXITCODE -ne 0) { throw 'Could not create test database' }

  # First reject a bad checksum, then a package whose installer exits unsuccessfully.
  $stub = Join-Path $fixture 'TradingJournal'
  New-Item -ItemType Directory -Path $stub | Out-Null
  Set-Content (Join-Path $stub 'JOURNAL_VERSION') 'v1.0.2' -Encoding ASCII
  Set-Content (Join-Path $stub 'Install-Journal.cmd') '@exit /b 1' -Encoding ASCII
  Compress-Archive -LiteralPath $stub -DestinationPath $archive
  $badChecksum = $true
  Assert-RejectedUpdate 'Release checksum mismatch'
  $badChecksum = $false
  Assert-RejectedUpdate 'Update build failed'
  if (@(Get-ChildItem -LiteralPath $fixture -Directory -Filter '*.failed-*').Count -ne 0) { throw 'Failed attempt leaked' }
  Assert-Database $sourceDb

  if ((Get-Content (Join-Path $original 'JOURNAL_VERSION')) -ne 'v1.0.1') {throw 'Rollback failed'}
  # Retry the same target with the tracked candidate, including the real installer.
  git -C "$PSScriptRoot/.." archive --format=zip --prefix=TradingJournal/ "--output=$archive" HEAD
  if ($LASTEXITCODE -ne 0) { throw 'Could not archive the candidate' }
  $package = [IO.Compression.ZipFile]::Open($archive, 'Update')
  try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($package,(Join-Path $stub 'JOURNAL_VERSION'),'TradingJournal/JOURNAL_VERSION') | Out-Null
  } finally { $package.Dispose() }
  & $scriptFile -ExpectedRevision v1.0.2
  if (Test-Path -LiteralPath $installed) {throw 'Created sibling installation'}
  $installed = $original
  if ((Get-Content (Join-Path $original 'JOURNAL_VERSION')) -ne 'v1.0.2') {throw 'Version not updated'}
  if (!(Test-Path -LiteralPath (Join-Path $installed 'apps/web/.next/BUILD_ID'))) { throw 'Missing production build' }
  Assert-Database $sourceDb
  Assert-Database (Join-Path $installed 'apps/web/data/journal.db')
  $copies = @(Get-ChildItem -LiteralPath $env:JOURNAL_BACKUP_DIR -Filter 'JournalLab-PreUpdate-*.db')
  if ($copies.Count -ne 2) { throw 'Expected recovery copies for both builds' }
  foreach ($copy in $copies) { Assert-Database $copy.FullName }
  if ((Get-Content (Join-Path $installed 'apps/web/data/note.txt')) -ne 'ancillary fixture') { throw 'Missing ancillary file' }
  Write-Host 'Verified Windows failure recovery, retry, production build and all three database copies.'
} finally {
  foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name,$previous[$name]) }
  if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force }
}
