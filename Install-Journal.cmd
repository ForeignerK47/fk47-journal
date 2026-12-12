@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Installing Node.js LTS. Approve the installer if prompted.
 winget install --id OpenJS.NodeJS.LTS -e --source winget
 if errorlevel 1 goto fail
 set "PATH=%ProgramFiles%\nodejs;%PATH%"
)
node -e "if(+process.versions.node.split('.')[0]<22)process.exit(1)"
if errorlevel 1 goto fail
call npm exec --yes --package=pnpm@11.0.8 -- pnpm install --frozen-lockfile
if errorlevel 1 goto fail
call npm exec --yes --package=pnpm@11.0.8 -- pnpm test
if errorlevel 1 goto fail
call npm exec --yes --package=pnpm@11.0.8 -- pnpm typecheck
if errorlevel 1 goto fail
set "JOURNAL_LOCAL_BUILD=1"
call npm exec --yes --package=pnpm@11.0.8 -- pnpm build
if errorlevel 1 goto fail
echo Installation and validation complete.
call "%~dp0Start-Journal.cmd"
exit /b %errorlevel%
:fail
echo Installation failed. Do not use the journal until the error is resolved.
pause
exit /b 1
