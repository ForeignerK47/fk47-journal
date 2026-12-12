$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Close the journal server first.' }
if ($env:JOURNAL_DATA_DIR) { throw 'Custom data directory: use a manual backup and update.' }
$repo = 'ForeignerK47/trade-journal'
$headers = @{ 'User-Agent' = 'LuxJournalUpdater' }
$runs = Invoke-RestMethod -Headers $headers -Uri "https://api.github.com/repos/$repo/actions/workflows/mt5-validation.yml/runs?branch=feature%2Fmt5-auto-sync&status=success&per_page=1"
$run = $runs.workflow_runs | Select-Object -First 1
if (!$run -or $run.head_sha -notmatch '^[a-f0-9]{40}$') { throw 'No validated revision found.' }
$sha = $run.head_sha
$dest = Join-Path (Split-Path $root -Parent) ("TradingJournal-" + $sha.Substring(0,12))
if (Test-Path $dest) { throw "Update folder already exists: $dest" }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
try {
 Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$repo/archive/$sha.zip" -OutFile (Join-Path $tmp 'source.zip')
 Expand-Archive (Join-Path $tmp 'source.zip') (Join-Path $tmp 'source')
 $source = Get-ChildItem (Join-Path $tmp 'source') -Directory | Select-Object -First 1
 Move-Item $source.FullName $dest
 $data = Join-Path $root 'apps\web\data'
 if (!(Test-Path (Join-Path $data 'journal.db'))) { throw 'Existing database not found; original installation unchanged.' }
 Copy-Item $data (Join-Path $dest 'apps\web\data') -Recurse
 Write-Host "Original installation retained at $root. New installation: $dest"
 & (Join-Path $dest 'Install-Journal.cmd')
 if ($LASTEXITCODE -ne 0) { throw 'Update installation failed; original folder retained.' }
} finally { Remove-Item $tmp -Recurse -Force }
