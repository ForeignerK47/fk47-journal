param([string]$ExpectedRevision, [switch]$StartAfter)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Close the journal server first.' }
if (Get-ChildItem -LiteralPath $root -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if (Get-ChildItem -LiteralPath (Join-Path $root 'apps\web') -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if ($env:JOURNAL_DATA_DIR) { throw 'Custom data directory: use a manual backup and update.' }
$repo = 'ForeignerK47/trade-journal'
$headers = @{ 'User-Agent' = 'FK47JournalUpdater' }
$release = Invoke-RestMethod -Headers $headers -Uri "https://api.github.com/repos/$repo/releases/latest"
$tag = $release.tag_name
if ($release.draft -ne $false -or $release.prerelease -ne $false -or $tag -cnotmatch '^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$') { throw 'No stable release found.' }
if ($ExpectedRevision -and $ExpectedRevision -cne $tag) { throw 'Release changed; check again.' }
$currentFile = Join-Path $root 'JOURNAL_VERSION'
if (Test-Path $currentFile) {
 $current = (Get-Content -LiteralPath $currentFile -Raw).Trim()
 if ($current -cnotmatch '^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$') { throw 'Invalid installed version.' }
 if ([version]$tag.Substring(1) -le [version]$current.Substring(1)) { throw 'No newer stable version.' }
}
foreach ($name in @('TradeJournal-CMD.zip','TradeJournal-CMD.zip.sha256')) {
 if (@($release.assets | Where-Object { $_.name -ceq $name }).Count -ne 1) { throw 'Missing release asset.' }
}
$dest = Join-Path (Split-Path $root -Parent) ("FK47-Journal-" + $tag)
if (Test-Path $dest) { throw "Update folder already exists: $dest" }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
try {
 $zip = Join-Path $tmp 'source.zip'
 $checksum = Join-Path $tmp 'checksum.txt'
 Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$repo/releases/download/$tag/TradeJournal-CMD.zip" -OutFile $zip
 Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$repo/releases/download/$tag/TradeJournal-CMD.zip.sha256" -OutFile $checksum
 $line = (Get-Content -LiteralPath $checksum -Raw).Trim()
 if ($line -notmatch '^([a-fA-F0-9]{64})\s+\*?TradeJournal-CMD\.zip
 Expand-Archive (Join-Path $tmp 'source.zip') (Join-Path $tmp 'source')
 $source = Get-ChildItem (Join-Path $tmp 'source') -Directory | Select-Object -First 1
 Move-Item $source.FullName $dest
 Set-Content -LiteralPath (Join-Path $dest 'JOURNAL_VERSION') -Value $tag -Encoding ascii
 $data = Join-Path $root 'apps\web\data'
 if (!(Test-Path (Join-Path $data 'journal.db'))) { throw 'Existing database not found; original installation unchanged.' }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during update; stop it and retry.' }
 if (Test-Path (Join-Path $dest 'apps\web\data')) { throw 'Unexpected data directory in downloaded source.' }
 # Build before taking the final snapshot, using an isolated temporary database.
 $buildData = Join-Path $tmp 'build-data'
 try {
   $env:JOURNAL_DATA_DIR = $buildData
   & (Join-Path $dest 'Install-Journal.cmd') --no-start
   if ($LASTEXITCODE -ne 0) { throw 'Update build failed; original retained.' }
 } finally { Remove-Item Env:JOURNAL_DATA_DIR -ErrorAction SilentlyContinue }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during build; original retained.' }
 $newData = Join-Path $dest 'apps\web\data'
 if (Test-Path $newData) { throw 'Unexpected database created during build.' }
 New-Item -ItemType Directory -Path $newData | Out-Null
 # Run the new helper with the old installation's already installed SQLite module.
 $helper = Join-Path $dest 'apps\web\upgrade-snapshot.cjs'
 $oldNodePath = $env:NODE_PATH
 try {
   $env:NODE_PATH = Join-Path $root 'apps\web\node_modules'
   & node $helper (Join-Path $data 'journal.db') (Join-Path $newData 'journal.db') --copy-ancillary
   if ($LASTEXITCODE -ne 0) { throw 'Database snapshot failed; original installation retained.' }
 } finally { $env:NODE_PATH = $oldNodePath }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during update; original retained.' }
 Write-Host "Original installation retained at $root. New installation: $dest"
 Write-Host 'Migration complete. Start only the new installation using Start-Journal.cmd.'
 if ($StartAfter) { Start-Process -FilePath (Join-Path $dest 'Start-Journal.cmd') -WorkingDirectory $dest }
} finally { Remove-Item $tmp -Recurse -Force }
) { throw 'Invalid checksum file.' }
 $expected = $Matches[1]
 if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) { throw 'Release checksum mismatch.' }
 Expand-Archive (Join-Path $tmp 'source.zip') (Join-Path $tmp 'source')
 $source = Get-ChildItem (Join-Path $tmp 'source') -Directory | Select-Object -First 1
 Move-Item $source.FullName $dest
 Set-Content -LiteralPath (Join-Path $dest 'JOURNAL_REVISION') -Value $sha -Encoding ascii
 $data = Join-Path $root 'apps\web\data'
 if (!(Test-Path (Join-Path $data 'journal.db'))) { throw 'Existing database not found; original installation unchanged.' }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during update; stop it and retry.' }
 if (Test-Path (Join-Path $dest 'apps\web\data')) { throw 'Unexpected data directory in downloaded source.' }
 # Build before taking the final snapshot, using an isolated temporary database.
 $buildData = Join-Path $tmp 'build-data'
 try {
   $env:JOURNAL_DATA_DIR = $buildData
   & (Join-Path $dest 'Install-Journal.cmd') --no-start
   if ($LASTEXITCODE -ne 0) { throw 'Update build failed; original retained.' }
 } finally { Remove-Item Env:JOURNAL_DATA_DIR -ErrorAction SilentlyContinue }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during build; original retained.' }
 $newData = Join-Path $dest 'apps\web\data'
 if (Test-Path $newData) { throw 'Unexpected database created during build.' }
 New-Item -ItemType Directory -Path $newData | Out-Null
 # Run the new helper with the old installation's already installed SQLite module.
 $helper = Join-Path $dest 'apps\web\upgrade-snapshot.cjs'
 $oldNodePath = $env:NODE_PATH
 try {
   $env:NODE_PATH = Join-Path $root 'apps\web\node_modules'
   & node $helper (Join-Path $data 'journal.db') (Join-Path $newData 'journal.db') --copy-ancillary
   if ($LASTEXITCODE -ne 0) { throw 'Database snapshot failed; original installation retained.' }
 } finally { $env:NODE_PATH = $oldNodePath }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Journal restarted during update; original retained.' }
 Write-Host "Original installation retained at $root. New installation: $dest"
 Write-Host 'Migration complete. Start only the new installation using Start-Journal.cmd.'
 if ($StartAfter) { Start-Process -FilePath (Join-Path $dest 'Start-Journal.cmd') -WorkingDirectory $dest }
} finally { Remove-Item $tmp -Recurse -Force }
