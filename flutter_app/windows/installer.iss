; Inno Setup：把編譯好的程式包成一個安裝檔。只裝給目前使用者，不需要系統管理員權限
#define AppVersion GetVersionNumbersString("..\build\windows\x64\runner\Release\starwish.exe")

[Setup]
AppId={{6E3F6A0B-6B8C-4B0B-9C39-6B7C6C1F5A51}
AppName=星願清單
AppVersion={#AppVersion}
AppPublisher=Lex-H
DefaultDirName={localappdata}\Programs\Starwish
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
CloseApplications=yes
SetupIconFile=runner\resources\app_icon.ico
UninstallDisplayIcon={app}\starwish.exe
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
OutputDir=..\build\installer
OutputBaseFilename=StarwishSetup

[Tasks]
Name: desktopicon; Description: "{cm:CreateDesktopIcon}"

[Files]
Source: "..\build\windows\x64\runner\Release\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\星願清單"; Filename: "{app}\starwish.exe"
Name: "{autodesktop}\星願清單"; Filename: "{app}\starwish.exe"; Tasks: desktopicon

[UninstallRun]
Filename: "{sys}\schtasks.exe"; Parameters: "/delete /f /tn ""Starwish Alarm"""; Flags: runhidden; RunOnceId: "AlarmTask"

[Run]
Filename: "{app}\starwish.exe"; Description: "{cm:LaunchProgram,星願清單}"; Flags: nowait postinstall skipifsilent
