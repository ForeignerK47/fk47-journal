@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Update-Journal.ps1"
pause
