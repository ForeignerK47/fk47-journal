param([string]$ExpectedRevision, [switch]$StartAfter)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Close the journal server first.' }
if (Get-ChildItem -LiteralPath $root -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if (Get-ChildItem -LiteralPath (Join-Path $root 'apps\web') -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if ($env:JOURNAL_DATA_DIR) { throw 'Custom data directory: use a manual backup and update.' }
$repo = 'ForeignerK47/trade-journal'
$headers = @{ 'User-Agent' = 'FK47JournalUpdater' }
$runs = Invoke-RestMethod -Headers $headers -Uri "https://api.github.com/repos/$repo/actions/workflows/mt5-validation.yml/runs?branch=feature%2Fmt5-auto-sync&status=success&per_page=1"
$run = $runs.workflow_runs | Select-Object -First 1
if (!$run -or $run.head_sha -notmatch '^[a-f0-9]{40}$') { throw 'No validated revision found.' }
if ($run.head_branch -ne 'feature/mt5-auto-sync' -or $run.conclusion -ne 'success' -or $run.head_repository.full_name -ne $repo) { throw 'Unexpected validation source.' }
$sha = $run.head_sha
if ($ExpectedRevision -and $ExpectedRevision -ne $sha) { throw 'Validated revision changed; restart the journal and check again.' }
$dest = Join-Path (Split-Path $root -Parent) ("TradingJournal-" + $sha.Substring(0,12))
if (Test-Path $dest) { throw "Update folder already exists: $dest" }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
try {
 Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$repo/archive/$sha.zip" -OutFile (Join-Path $tmp 'source.zip')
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
