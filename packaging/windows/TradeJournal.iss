; Per-user prebuilt installer. Generated databases are not uninstall entries.
#define JournalVersion "1.0.0"
[Setup]
AppId=ForeignerK47.TradeJournal
AppName=Trade Journal MT5
AppVersion={#JournalVersion}
ArchitecturesAllowed=x64compatible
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
Name: "{userdesktop}\Trade Journal MT5"; Filename: "{app}\Start-Journal.cmd"; WorkingDir: "{app}"; Tasks: desktopicon
[Run]
Filename: "{cmd}"; Parameters: "/c ""{app}\Start-Journal.cmd"""; WorkingDir: "{app}"; Description: "Start journal"; Flags: postinstall skipifsilent nowait
[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if DirExists(ExpandConstant('{app}')) then
    Result := 'Choose a new installation folder. Existing journal folders are never overwritten. Use the documented side-by-side update procedure for existing data.';
end;
