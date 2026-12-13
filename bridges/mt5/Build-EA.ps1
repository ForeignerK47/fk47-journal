# Compile in an isolated directory. Never change a running terminal or replace a deployed EA.
param([string] $MetaEditor)
$ErrorActionPreference = 'Stop'
if (-not $MetaEditor) {
    $editors = @(Get-ChildItem -Path "$env:ProgramFiles\*\MetaEditor64.exe" -File -ErrorAction SilentlyContinue)
    if ($editors.Count -ne 1) {
        throw 'Specify -MetaEditor with the full path of the MetaEditor64.exe installed with your terminal, or use F7 in MetaEditor.'
    }
    $MetaEditor = $editors[0].FullName
}
$editor = Get-Item -LiteralPath $MetaEditor
if ($editor.Name -ne 'MetaEditor64.exe' -or $editor.PSIsContainer) { throw 'Select MetaEditor64.exe.' }
$build = Join-Path ([IO.Path]::GetTempPath()) ("JournalLabSync-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $build | Out-Null
$source = Join-Path $build 'JournalLabSync.mq5'
$log = Join-Path $build 'compile.log'
$binary = Join-Path $build 'JournalLabSync.ex5'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'JournalLabSync.mq5') -Destination $source
Write-Output "Build directory $build"
$process = Start-Process -FilePath $editor.FullName -ArgumentList @(('/compile:"' + $source + '"'), ('/log:"' + $log + '"')) -PassThru
if (-not $process.WaitForExit(120000)) { throw 'Compiler still running. Check MetaEditor.' }
if (-not (Test-Path -LiteralPath $log)) { throw 'No compiler log. Compile manually with F7.' }
Get-Content -LiteralPath $log
if (-not (Test-Path -LiteralPath $binary) -or (Get-Item -LiteralPath $binary).Length -eq 0 -or
    -not (Select-String -LiteralPath $log -Pattern '\b0 errors?, 0 warnings?\b' -Quiet)) {
    throw 'Compilation not verified. Inspect the log before using the EA.'
}
Write-Output "Compiled EA $binary"
Get-FileHash -Algorithm SHA256 -LiteralPath $binary
