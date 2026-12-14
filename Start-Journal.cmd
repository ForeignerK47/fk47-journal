@echo off
setlocal
cd /d "%~dp0"
if exist ".journal-update.lock" (
 echo Update in progress. Wait for completion.
 exit /b 1
)
if not exist "apps\web\.next\BUILD_ID" (
 echo Run Install-Journal.cmd first.
 pause
 exit /b 1
)
powershell -NoProfile -Command "if(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue){exit 1}"
if errorlevel 1 (
 echo Port 3000 is already in use. Close the existing server before starting.
 pause
 exit /b 1
)
start "" powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000 -TimeoutSec 2 | Out-Null; Start-Process 'http://127.0.0.1:3000'; exit}catch{Start-Sleep -Seconds 1}}"
set "JOURNAL_LOCAL_BUILD=1"
set "JOURNAL_AUTO_BACKUP=1"
if not defined JOURNAL_BACKUP_DIR set "JOURNAL_BACKUP_DIR=%USERPROFILE%\Downloads\TradingJournalBackups"
node "%~dp0Journal-Launcher.cjs"
pause
