; Per-user source installer. Generated databases and dependencies are not uninstall entries.
#define JournalVersion "1.0.0"
[Setup]
AppId=ForeignerK47.TradeJournal
AppName=Trade Journal MT5
AppVersion={#JournalVersion}
AppPublisher=ForeignerK47 (based on LuxAlgo Trade Journal)
DefaultDirName={localappdata}\Programs\TradeJournalMT5
DefaultGroupName=Trade Journal MT5
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
UsePreviousAppDir=no
OutputDir=output
OutputBaseFilename=TradeJournal-MT5-Setup
Compression=lzma2
SolidCompression=yes
UninstallDisplayName=Trade Journal MT5
[Tasks]
Name: desktopicon; Description: "Create a desktop shortcut"; Flags: unchecked
[Files]
Source: "payload\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\Trade Journal MT5"; Filename: "{app}\Start-Journal.cmd"; WorkingDir: "{app}"
Name: "{group}\Install or repair dependencies"; Filename: "{app}\Install-Journal.cmd"; WorkingDir: "{app}"
Name: "{userdesktop}\Trade Journal MT5"; Filename: "{app}\Start-Journal.cmd"; WorkingDir: "{app}"; Tasks: desktopicon
[Run]
Filename: "{cmd}"; Parameters: "/c ""{app}\Install-Journal.cmd"""; WorkingDir: "{app}"; Description: "Install dependencies, validate and start journal"; Flags: postinstall skipifsilent nowait
[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if DirExists(ExpandConstant('{app}')) then
    Result := 'Choose a new installation folder. Existing journal folders are never overwritten. Use the documented side-by-side update procedure for existing data.';
end;
