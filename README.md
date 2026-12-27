<div align="center">
<img src="docs/brand.svg" alt="" width="90">

# SoundCloud+

**Release 1.1 (Build 434) · Windows 10 / 11 x64**

Your SoundCloud feed and local music in one desktop player.

[**Download setup**](https://github.com/Gener8it/SoundCloudPlus/releases/latest/download/SoundCloudPlus-Setup-x64.exe)　·　[**Portable ZIP**](https://github.com/Gener8it/SoundCloudPlus/releases/latest/download/SoundCloudPlus-Windows-x64.zip)　·　[**Source ZIP**](https://github.com/Gener8it/SoundCloudPlus/releases/latest/download/SoundCloudPlus-Source.zip)　·　[Release notes](https://github.com/Gener8it/SoundCloudPlus/releases/latest)
</div>

## Listen your way

- **Keep your place.** Sign in to browse recommendations, playlists, likes and the feed. Open your local library while a cloud track keeps playing.
- **Shape the sound.** Adjust speed, reverb, bass and EQ. Try Spatial Audio or Omnitone on headphones and switch back to stereo with one click.
- **Follow the lyrics.** When synced lyrics are available, timestamps adjust to playback speed. Click a line to jump to it.
- **Bring your own music.** Drag tracks or folders into Local files to see embedded artwork and tags. Save eligible downloads in a dedicated section of the library.
- **Stay in your workflow.** Use the mini-player, tray menu, media keys and Windows taskbar controls. Optional Discord Rich Presence displays what you are listening to.
- **Make it fit.** Choose a light or dark theme, compact layout and interface scale. English, Russian, Spanish, Brazilian Portuguese, German, French, Simplified Chinese and Japanese are available.

## Install and update

Choose **Setup** for a per-user installation. For portable use, extract the entire **Windows x64 ZIP** and run `SoundCloud+.exe`. The player requires .NET Framework 4.8 and [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

The player checks GitHub Releases in the background. Use **Settings → Check for updates** or the tray menu at any time. After confirmation, it verifies the installer digest and release signature before opening setup. To stay portable, replace the extracted files with the latest ZIP while the app is closed.

**Windows may report an unknown publisher.** This build is self-signed. Compare the SHA-256 of your download with `SHA256SUMS.txt` on the [release page](https://github.com/Gener8it/SoundCloudPlus/releases/latest).

## Build from source

On Windows x64, install PowerShell 7, the .NET 9 SDK and the .NET Framework 4.8 Developer Pack. Extract the source ZIP or clone this repository. Open PowerShell in the root of the project and run

```powershell
./src/build.ps1
```

The script compiles the player into `src/app/SoundCloud+.exe`. Leave the DLLs beside it. You can run this build without signing it. See [BUILDING.md](BUILDING.md) for the installer, dependencies and release process.

The [source directory](src) contains the Windows shell, audio processing, local library, interface and translations. The [website](https://gener8it.github.io/SoundCloudPlus/) is built from [docs](docs).

## Privacy and support

SoundCloud runs in an embedded WebView2 session. Account data and local library references stay in your Windows profile. Online features contact their respective providers. Lyrics lookups use track metadata. Discord activity is optional. Public sharing of local artwork is off by default. Enabling it sends the current cover thumbnail to a temporary image host.

[Report an issue](https://github.com/Gener8it/SoundCloudPlus/issues/new) with your build number and steps to reproduce it. Remove personal data from screenshots and logs.

## License

Copyright © 2026 Gener8it and SoundCloud+ contributors. The player is free software under the [GNU General Public License, version 3 only](LICENSE) (GPL-3.0-only). It comes without warranty. Third-party components retain their own [licenses and notices](BUILDING.md#dependencies).

SoundCloud+ is an independent, unofficial client. It is not affiliated with or endorsed by SoundCloud.
