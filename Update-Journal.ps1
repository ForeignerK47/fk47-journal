param([string]$ExpectedRevision, [switch]$StartAfter)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Close the journal server first.' }
if (Get-ChildItem -LiteralPath $root -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if (Get-ChildItem -LiteralPath (Join-Path $root 'apps\web') -Force -File | Where-Object { $_.Name -like '.env*' -and $_.Name -ne '.env.example' }) { throw 'Custom environment files: manual migration required.' }
if ($env:JOURNAL_DATA_DIR) { throw 'Custom data directory: use a manual backup and update.' }
$repo = 'ForeignerK47/the-journal-lab'
$headers = @{ 'User-Agent' = 'JournalLabUpdater' }
$release = Invoke-RestMethod -TimeoutSec 30 -Headers $headers -Uri "https://api.github.com/repos/$repo/releases/latest"
$tag = $release.tag_name
if ($release.draft -ne $false -or $release.prerelease -ne $false -or $tag -cnotmatch '^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$') { throw 'No stable release found.' }
if ($ExpectedRevision -and $ExpectedRevision -cne $tag) { throw 'Release changed; check again.' }
$currentFile = Join-Path $root 'JOURNAL_VERSION'
if (Test-Path $currentFile) {
 $current = (Get-Content -LiteralPath $currentFile -Raw).Trim()
 if ($current -cnotmatch '^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$') { throw 'Invalid installed version.' }
 if ([version]$tag.Substring(1) -le [version]$current.Substring(1)) { throw 'No newer stable version.' }
}
foreach ($name in @('The-Journal-Lab.zip','The-Journal-Lab.zip.sha256')) {
 if (@($release.assets | Where-Object { $_.name -ceq $name }).Count -ne 1) { throw 'Missing release asset.' }
}
$cleanup = $true
$attempt = [guid]::NewGuid().ToString()
$stage = Join-Path (Split-Path $root -Parent) (".journal-stage-" + $attempt)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
$lock = [IO.FileStream]::new((Join-Path $root '.journal-update.lock'),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None,4096,[IO.FileOptions]::DeleteOnClose)
try {
 $zip = Join-Path $tmp 'source.zip'
 $checksum = Join-Path $tmp 'checksum.txt'
 Invoke-WebRequest -TimeoutSec 180 -UseBasicParsing -Uri "https://github.com/$repo/releases/download/$tag/The-Journal-Lab.zip" -OutFile $zip
 Invoke-WebRequest -TimeoutSec 180 -UseBasicParsing -Uri "https://github.com/$repo/releases/download/$tag/The-Journal-Lab.zip.sha256" -OutFile $checksum
 $line = (Get-Content -LiteralPath $checksum -Raw).Trim()
 if ($line -notmatch '^([a-fA-F0-9]{64})\s+\*?The-Journal-Lab\.zip$') { throw 'Invalid checksum file.' }
 $expected = $Matches[1]
 if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) { throw 'Release checksum mismatch.' }
 Expand-Archive -LiteralPath $zip -DestinationPath $stage
 $source = Join-Path $stage 'TradingJournal'
 if ((Get-Content -LiteralPath (Join-Path $source 'JOURNAL_VERSION') -Raw).Trim() -cne $tag) { throw 'Package version mismatch.' }
 $data = Join-Path $root 'apps\web\data'
 if (!(Test-Path -LiteralPath (Join-Path $data 'journal.db'))) { throw 'Existing database not found; original installation unchanged.' }
 if (Test-Path -LiteralPath (Join-Path $source 'apps\web\data')) { throw 'Unexpected packaged data.' }
 if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Close the journal server first.' }
 $backupRoot = if ($env:JOURNAL_BACKUP_DIR) { $env:JOURNAL_BACKUP_DIR } else { Join-Path $env:USERPROFILE 'Downloads\TradingJournalBackups' }
 New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
 $preUpdate = Join-Path $backupRoot ("JournalLab-PreUpdate-" + $attempt + ".db")
 & node (Join-Path $root 'apps\web\upgrade-snapshot.cjs') (Join-Path $data 'journal.db') $preUpdate
 if ($LASTEXITCODE -ne 0) { throw 'Pre-update backup failed; original installation retained.' }
 Write-Host "Verified pre-update backup: $preUpdate"
 # Keep the install path stable for pnpm junctions. Never relocate the data directory.
 $swap = @'
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const [root,src,build]=process.argv.slice(2);
const old=path.join(path.dirname(src),"rollback"), undo=[];
function exists(p){return !!fs.lstatSync(p,{throwIfNoEntry:false})}
function move(a,b){
 fs.mkdirSync(path.dirname(b),{recursive:true});
 fs.renameSync(a,b);
}
function install(dir){
 const names=new Set(fs.readdirSync(path.join(src,dir)));
 names.add("node_modules");
 if(dir==="apps/web")names.add(".next");
 for(const name of names){
  const rel=dir?dir+"/"+name:name;
  if(rel==="apps"||rel==="apps/web"){
   if(!fs.lstatSync(path.join(root,rel)).isDirectory())throw Error("Invalid application directory");
   install(rel);continue;
  }
  if(rel.toLowerCase()==="apps/web/data"||name===".git")throw Error("Reserved path");
  const target=path.join(root,rel),saved=path.join(old,rel),incoming=path.join(src,rel);
  if(name==="Update-Journal.cmd" && exists(target) && fs.readFileSync(target).equals(fs.readFileSync(incoming)))continue;
  if(exists(target))move(target,saved);
  undo.push(()=>{if(exists(target))move(target,path.join(path.dirname(src),"discard",rel));if(exists(saved))move(saved,target)});
  if(exists(incoming))move(incoming,target);
 }
}
try{
 install("");
 const run=cp.spawnSync("cmd.exe",["/d","/c","Install-Journal.cmd","--no-start"],{cwd:root,stdio:"inherit",env:{...process.env,JOURNAL_DATA_DIR:build}});
 if(run.status!==0||!exists(path.join(root,"apps/web/.next/BUILD_ID")))throw Error("Build failed");
}catch(e){
 console.error(e.message);
 let failed=false;
 for(const restore of undo.reverse())try{restore()}catch(err){failed=true;console.error(err.message)}
 process.exit(failed?2:1);
}
'@
 $cleanup = $false
 $swap | & node - $root $source (Join-Path $tmp 'build-data')
 $rc = $LASTEXITCODE
 if ($rc -eq 1) { $cleanup = $true; throw 'Update build failed; original restored.' }
 if ($rc -ne 0) { throw "Recovery required. Preserve $stage and $preUpdate." }
 $cleanup = $true
 Write-Host "Updated in place at $root"
 $lock.Dispose()
 if ($StartAfter) { Start-Process -FilePath (Join-Path $root 'Start-Journal.cmd') -WorkingDirectory $root }
} finally {
 if (!$cleanup) { Write-Warning "Recovery files retained at $stage" }
 foreach ($folder in @($stage,$tmp)) {
   if ($folder -eq $stage -and !$cleanup) { continue }
   if (Test-Path -LiteralPath $folder) {
     & node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true,maxRetries:3})" $folder
     if ($LASTEXITCODE -ne 0) { Write-Warning "Temporary files retained at $folder" }
   }
 }
 $lock.Dispose()
}
