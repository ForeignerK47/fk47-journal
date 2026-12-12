@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy RemoteSigned -Command "$p=Join-Path (Get-Location) 'Update-Journal.ps1'; Unblock-File -LiteralPath $p -ErrorAction Stop; & $p"
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
