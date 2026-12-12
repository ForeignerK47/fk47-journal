@echo off
setlocal
cd /d "%~dp0"
set "JOURNAL_DATA_DIR=%~dp0apps\web\data"
set "JOURNAL_AUTO_BACKUP=1"
set "HOSTNAME=127.0.0.1"
set "PORT=3000"
set "NODE_ENV=production"
powershell -NoProfile -Command "if(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue){exit 1}"
if errorlevel 1 (
 echo Port 3000 is already in use.
 pause
 exit /b 1
)
if /i not "%~1"=="--no-browser" start "" powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000 -TimeoutSec 2 | Out-Null; Start-Process 'http://127.0.0.1:3000'; exit}catch{Start-Sleep -Seconds 1}}"
"%~dp0runtime\node.exe" "%~dp0apps\web\server.js"
exit /b %errorlevel%
