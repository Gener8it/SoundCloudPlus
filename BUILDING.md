# Building SoundCloud+ on Windows

## Player

Install the [.NET SDK](https://dotnet.microsoft.com/download/dotnet/9.0), [.NET Framework 4.8 Developer Pack](https://dotnet.microsoft.com/download/dotnet-framework/net48) and PowerShell 7. Build 434 was tested on Windows x64 with SDK 9.0.308. Install [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) to run the player.

From the repository root, run `pwsh -File ./src/build.ps1`. The script uses the SDK's C# compiler and the .NET Framework reference assemblies. It embeds the UI and localization resources into the executable. No GitHub account, certificate or SoundCloud credentials are needed to compile.

Run `./src/app/SoundCloud+.exe` with the DLLs in place. Close an existing instance first. Local builds use the same Windows profile as the installed app.

## Source map

| Area | Entry points in src |
| --- | --- |
| Windows shell and WebView2 | Player.cs, Main.xaml, Mini.xaml, Shell.cs |
| Interface and localization | desktop.js, pages.js, frame.html, style.css, Language.cs, languages.tsv |
| Local music and metadata | Local.cs, Metadata.cs, Downloads.cs |
| DSP and playback | spatial-engine.js, spatial-dsp.js, remix-engine.js, player.js |
| Integrations | Presence.cs, LocalPresence.cs, Lyrics.cs, Updates.cs |

English is the default interface language. The existing translation keys and language resources support the other seven languages.

## Dependencies

The source bundle includes the DLLs used in the release so the compiler can run offline. The original component licenses are in [src/app](src/app).

| Component | Version | Notices |
| --- | --- | --- |
| Microsoft WebView2 SDK | 1.0.3179.45 | [License](src/app/LICENSE.txt), [notices](src/app/NOTICE.txt) |
| DiscordRPC | 1.6.1.70 | [License](src/app/LICENSE-DiscordRPC.txt) |
| NAudio | 2.2.1 | [License](src/app/LICENSE-NAudio.txt) |
| Newtonsoft.Json | 13.0.4 | [License](src/app/LICENSE-Newtonsoft.txt) |
| TagLibSharp | 2.3.0 | [License](src/app/LICENSE-TagLibSharp.txt), [library source](src/app/LICENSE-TagLibSharp-source.zip) |
| Omnitone | bundled JavaScript | [License](src/app/LICENSE-Omnitone.txt), [upstream](https://github.com/GoogleChrome/omnitone) |

## Installer and updates

For a test installer, install Inno Setup 6 and Windows SDK SignTool. Run `pwsh -File ./src/build-installer.ps1 -LocalTestCertificate`. This creates or reuses a non-exportable test certificate in your personal Windows certificate store. It does not install a trusted root. Output goes to `src/dist`.

The official download channel uses tags such as `v1.1-build.434`. The updater checks the installer against GitHub's SHA-256 digest and a detached CMS signature bound to the exact tag and filename. The public verification fingerprint lives in `Updates.cs`. Private signing keys are outside the repository. The release packaging script requires the matching certificate via `-Thumbprint`.

For an independent distribution, configure your own repository and signer in the updater and release script. Use your own application identifiers and Windows data directory to keep the two installations separate.
