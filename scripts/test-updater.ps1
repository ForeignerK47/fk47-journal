# Exercise the actual updater without network, real journal data or a running launcher.
$ErrorActionPreference = 'Stop'
$base = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$root = Join-Path $base 'Original Journal'
$dest = Join-Path $base 'The-Journal-Lab-v1.0.2'
$originalData = $env:JOURNAL_DATA_DIR
try {
 Remove-Item Env:JOURNAL_DATA_DIR -ErrorAction SilentlyContinue
 New-Item -ItemType Directory -Path (Join-Path $root 'apps/web') -Force | Out-Null
 Copy-Item (Join-Path $PSScriptRoot '../Update-Journal.ps1') $root
 Set-Content (Join-Path $root 'JOURNAL_VERSION') 'v1.0.1'
 function Get-NetTCPConnection { }
 function Invoke-RestMethod {
   @{draft=$false;prerelease=$false;tag_name='v1.0.2';assets=@(@{name='The-Journal-Lab.zip'},@{name='The-Journal-Lab.zip.sha256'})}
 }
 function Invoke-WebRequest {
   param($OutFile)
   if ($OutFile.EndsWith('.zip')) { Set-Content $OutFile 'fixture' }
   else {
     $hash = (Get-FileHash (Join-Path (Split-Path $OutFile) 'source.zip')).Hash
     Set-Content $OutFile "$hash  The-Journal-Lab.zip"
   }
 }
 function Expand-Archive {
   param($DestinationPath)
   $package = Join-Path $DestinationPath 'TradingJournal'
   New-Item -ItemType Directory -Path $package -Force | Out-Null
   Set-Content (Join-Path $package 'JOURNAL_VERSION') 'v1.0.2'
 }
 foreach ($attemptNumber in 1,2) {
   try { & (Join-Path $root 'Update-Journal.ps1') -ExpectedRevision v1.0.2; throw 'Unexpected success' }
   catch { if ($_.Exception.Message -notlike 'Existing database not found*') { throw } }
   if (Test-Path $dest) { throw 'Retry blocked' }
   if (@(Get-ChildItem $base -Directory -Filter '*.failed-*').Count -ne $attemptNumber) {throw 'Failed attempt lost'}
   if (Get-ChildItem $base -Force -Filter '.journal-stage-*') {throw 'Stage leaked'}
 }
 New-Item -ItemType Directory -Path $dest | Out-Null
 Set-Content (Join-Path $dest 'keep') 'existing data'
 try { & (Join-Path $root 'Update-Journal.ps1'); throw 'Overwrite allowed' }
 catch { if ($_.Exception.Message -notlike 'Update folder already exists*') { throw } }
 if ((Get-Content (Join-Path $dest 'keep')) -ne 'existing data') { throw 'Existing data changed' }
} finally {
 $env:JOURNAL_DATA_DIR = $originalData
 Remove-Item -LiteralPath $base -Recurse -Force
}
