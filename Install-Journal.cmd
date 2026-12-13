@echo off
setlocal
set "JOURNAL_AUTO_BACKUP=0"
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 22 or newer is required. Install it separately before continuing.
 goto fail
)
node -e "if(+process.versions.node.split('.')[0]<22)process.exit(1)"
if errorlevel 1 goto fail
call npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm install --frozen-lockfile --package-import-method=copy
if errorlevel 1 goto fail
call npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm test
if errorlevel 1 goto fail
call npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm typecheck
if errorlevel 1 goto fail
set "JOURNAL_LOCAL_BUILD=1"
call npm.cmd exec --yes --package=pnpm@11.0.8 -- pnpm build
if errorlevel 1 goto fail
echo Installation and validation complete.
if /i "%~1"=="--no-start" exit /b 0
call "%~dp0Start-Journal.cmd"
exit /b %errorlevel%
:fail
echo Installation failed. Do not use the journal until the error is resolved.
if /i not "%~1"=="--no-start" pause
exit /b 1
