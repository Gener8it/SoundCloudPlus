$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$sdk=(dotnet --version).Trim()
$ref="${env:ProgramFiles(x86)}\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8"
$refs="mscorlib,Microsoft.CSharp,System,System.Core,System.Xaml,WindowsBase,PresentationCore,PresentationFramework,System.Drawing,System.Windows.Forms,System.Xml,System.Security,System.Web.Extensions,System.Net.Http" -split ',' | ForEach-Object { "/r:$ref\$_.dll" }
$args1=@('Player.cs','Updates.cs','Local.cs','Metadata.cs','Downloads.cs','ArtistDownload.cs','FreeSources.cs','MusicVerter.cs','/resource:DownloadPicker.xaml','/resource:track-tags.js','TrackTags.cs','/resource:official-download.js','/resource:local.js','/resource:local.css','Language.cs','/resource:languages.tsv','/resource:brand.svg','/resource:feed.css','Shell.cs','Presence.cs','LocalPresence.cs','TaskbarControls.cs','Lyrics.cs','LyricSources.cs','Genius.cs','/resource:lyrics.js','/resource:lyrics.css','/resource:frame.html','/resource:style.css','/resource:native.css','/resource:icons.js','/resource:marquee.js','/resource:record.js','/resource:omnitone.min.js','/resource:remix-engine.js','/resource:remix-ui.js','/resource:remix.css','/resource:spatial-dsp.js','/resource:spatial-engine.js','/resource:spatial-ui.js','/resource:spatial.css','/resource:preload.js','/resource:desktop.js','/resource:pages.js','/resource:pages.css','/resource:search.js','/resource:search.css','/resource:control.js','/out:app\SoundCloud+.exe','/resource:Main.xaml','/resource:Mini.xaml','/resource:player.js','/win32manifest:app.manifest')
dotnet "$env:ProgramFiles\dotnet\sdk\$sdk\Roslyn\bincore\csc.dll" /nologo /target:winexe /nostdlib /platform:x64 /optimize+ /win32icon:sound.ico /resource:icon.png @refs /r:app\Microsoft.Web.WebView2.Core.dll /r:app\Microsoft.Web.WebView2.Wpf.dll /r:app\DiscordRPC.dll /r:app\TagLibSharp.dll /r:app\NAudio.Core.dll /r:app\NAudio.Wasapi.dll "/r:$ref\Facades\netstandard.dll" /r:app\Newtonsoft.Json.dll @args1




















