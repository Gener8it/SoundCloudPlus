<div align="center">
<img src="docs/brand.svg" alt="" width="90">

# SoundCloud+

**Release 1.0 (Build 432) · Windows 10 / 11 x64**

Your SoundCloud feed and local music in one desktop player.

[**Download setup**](https://github.com/Gener8it/SoundCloudPlus/releases/latest/download/SoundCloudPlus-Setup-x64.exe)　·　[**Portable ZIP**](https://github.com/Gener8it/SoundCloudPlus/releases/latest/download/SoundCloudPlus-Windows-x64.zip)　·　[Release notes](https://github.com/Gener8it/SoundCloudPlus/releases/latest)　·　[Русский](README.ru.md)
</div>

## Listen your way

- **Keep your place.** Sign in to browse recommendations, playlists, likes and the feed. Open your local library while a cloud track keeps playing.
- **Shape the sound.** Adjust speed, reverb, bass and EQ. Try Spatial Audio or Omnitone on headphones and switch back to stereo with one click.
- **Follow the lyrics.** When a reliable timed match is available, the current line follows playback. Click a timed line to jump to it.
- **Bring your own music.** Import folders and see embedded artwork and track tags. Save eligible downloads in a dedicated section of the library.
- **Stay in your workflow.** Use the mini-player, tray menu, media keys and Windows taskbar controls. Optional Discord Rich Presence displays what you are listening to.
- **Make it fit.** Choose a light or dark theme, compact layout and interface scale. English, Russian, Spanish, Brazilian Portuguese, German, French, Simplified Chinese and Japanese are available.

## Install and update

Choose **Setup** for a per-user installation. For portable use, extract the entire **Windows x64 ZIP** and run `SoundCloud+.exe`. The automatic GitHub source archives contain this project page only. The player requires .NET Framework 4.8 and [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

The player checks GitHub Releases in the background. Use **Settings → Check for updates** or the tray menu at any time. After confirmation, it verifies the installer digest and release signature before opening setup. To stay portable, replace the extracted files with the latest ZIP while the app is closed.

**Windows may report an unknown publisher.** This build is self-signed. Compare the SHA-256 of your download with `SHA256SUMS.txt` on the [release page](https://github.com/Gener8it/SoundCloudPlus/releases/latest).

## Privacy and support

SoundCloud runs in an embedded WebView2 session. Account data and local library references stay in your Windows profile. Online features contact their respective providers. Lyrics lookups use track metadata. Discord activity is optional. Public sharing of local artwork is off by default. Enabling it sends the current cover thumbnail to a temporary image host.

[Report an issue](https://github.com/Gener8it/SoundCloudPlus/issues/new) with your build number and steps to reproduce it. Remove personal data from screenshots and logs.

SoundCloud+ is an independent, unofficial client. It is not affiliated with or endorsed by SoundCloud. This repository distributes Windows builds and documentation. The application source code is not published here.
