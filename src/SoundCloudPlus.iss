#define Player "SoundCloud+.exe"
#define Version GetFileVersion("app\" + Player)
[Setup]
AppId={{1D242E5E-C430-4899-A62E-2C9BC4602384}
AppName=SoundCloud+
AppVersion=Release 1.1 (Build 434)
AppVerName=SoundCloud+ Release 1.1 (Build 434)
AppPublisher=SoundCloud+ (unofficial desktop player)
VersionInfoVersion={#Version}
VersionInfoDescription=SoundCloud+ Setup (unofficial desktop player)
VersionInfoProductName=SoundCloud+
SetupIconFile=sound.ico
DefaultDirName={localappdata}\Programs\SoundCloudPlayer
DefaultGroupName=SoundCloud+
DisableProgramGroupPage=yes
AllowNoIcons=yes
DisableDirPage=auto
DisableWelcomePage=no
DisableReadyPage=no
WizardStyle=modern
UninstallDisplayName=SoundCloud+ Release 1.1 (Build 434)
UninstallDisplayIcon={app}\{#Player}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
CloseApplications=yes
RestartApplications=no
OutputDir=dist
OutputBaseFilename=SoundCloudPlus-Setup-x64
Compression=lzma2
SolidCompression=yes
SignTool=appsign
SignedUninstaller=yes
SignToolRetryCount=0

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"
Name: "japanese"; MessagesFile: "compiler:Languages\Japanese.isl"

[Messages]
english.WelcomeLabel2=This wizard installs SoundCloud+, an unofficial desktop player for SoundCloud, for your Windows account.%n%nRequires .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. Close the player before updating. Your library and settings will be kept.
russian.WelcomeLabel2=Мастер установит SoundCloud+ — неофициальный плеер SoundCloud для вашей учётной записи Windows.%n%nДля работы нужны .NET Framework 4.8 и Microsoft Edge WebView2 Runtime. Перед обновлением закройте плеер. Медиатека и настройки сохранятся.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "app\{#Player}"; DestDir: "{app}"; Flags: ignoreversion sign
Source: "app\*.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "app\LICENSE*.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "app\LICENSE-TagLibSharp-source.zip"; DestDir: "{app}"; Flags: ignoreversion
Source: "app\NOTICE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "Guide.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\SoundCloud+"; Filename: "{app}\{#Player}"; WorkingDir: "{app}"; Check: not WizardNoIcons
Name: "{userdesktop}\SoundCloud+"; Filename: "{app}\{#Player}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#Player}"; Description: "{cm:LaunchProgram,SoundCloud+}"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent
