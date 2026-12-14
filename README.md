<p align="center">
  <img src="docs/banner.png" width="100%" alt="Apple Music for Android TV">
</p>

<p align="center">
  <a href="https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk"><img src="https://img.shields.io/github/v/release/Ambar-07/AppleMusic-For-Android-TV?label=Download%20APK&color=fa233b&style=for-the-badge" alt="Download APK"></a>
  &nbsp;
  <img src="https://img.shields.io/badge/Android-9%2B%20(API%2028)-1c1c22?style=for-the-badge" alt="Android 9+">
  &nbsp;
  <img src="https://img.shields.io/badge/APK-~133%20KB-1c1c22?style=for-the-badge" alt="133 KB APK">
  &nbsp;
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1c1c22?style=for-the-badge" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#gallery">Gallery</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#performance">Performance</a> ·
  <a href="#architecture--security">Architecture & Security</a> ·
  <a href="#build-from-source">Build</a> ·
  <a href="#acknowledgments">Acknowledgments</a>
</p>

---

An open-source, ultra-lightweight Apple Music client for **Android TV 9+ and Google TV** — built to bring a native Apple TV-inspired experience (`SF Pro` typography, flowy album-art backgrounds, synced lyrics, and full D-pad navigation) even to older 1 GB RAM televisions like the Xiaomi Mi TV 4A.

Everything plays through Apple's official web player ([music.apple.com](https://music.apple.com)) inside an Android WebView using your TV's built-in Widevine DRM. No token extraction, no DRM bypass, and zero third-party servers.

> Requires an active Apple Music subscription. Independent project — not affiliated with or endorsed by Apple Inc.

<p align="center">
  <img src="docs/screenshots/now_lyrics.jpg" width="840" alt="Now Playing with synced lyrics and flowy album-art color mesh">
</p>

## Gallery

| | |
|---|---|
| ![Now Playing Carousel](docs/screenshots/now_controls.jpg) | ![Synced Lyrics](docs/screenshots/now_calm.jpg) |
| **Now Playing (Carousel)** — 3-cover queue stage, symmetrical transport controls, and full-width scrubber | **Now Playing (Lyrics)** — bold `SF Pro` synced lyrics over a flowy album-art color mesh |
| ![Browse](docs/screenshots/browse.jpg) | ![Radio](docs/screenshots/radio.jpg) |
| **Browse** — floating glass navigation pill, editorial spotlights, and Top 100 charts | **Radio** — Apple Music 1, Hits, Country, and live shows across regional storefronts |
| ![Album Detail](docs/screenshots/album.jpg) | ![Settings](docs/screenshots/settings.jpg) |
| **Album** — artwork ambient glow, Play/Shuffle controls, and clean tracklist | **Settings** — centered frosted tvOS card layout |

## Highlights

- **Runs on Android 9+ (API 28+) and 32-bit ARM TVs:** lowered `minSdkVersion` and `d8 --min-api` to 28 with zero native `.so` binaries, fixing package parsing errors on older TVs such as Xiaomi Mi TV 4A.
- **Native tvOS-inspired interface:** floating glass navigation bar, Top Picks cards with category eyebrows and color-matched footers, clean text-only Library pills, frosted grouped Settings, a minimal fast-lifting launch screen, and a custom acoustic-wave icon and TV banner.
- **Real Apple `SF Pro` typography:** renders the UI and lyrics in Apple's variable `SF Pro` font loaded by `music.apple.com` with optical display tracking.
- **Redesigned Now Playing:** 3-cover showcase (previous, current, next) with directional slide transitions, centered controls (Favorite, Shuffle, Previous, Play/Pause, Next, Repeat, Lyrics) with active dots, full-width elapsed/remaining scrubber, flowy album-art mesh backdrop, glowing word- and line-synced lyrics with intro dots, and artwork thumbnails in Up Next.
- **Engineered for 1 GB RAM / Mali-450 GPUs:** profiled on real Mi TV 4A hardware to cut GPU layers by ~72% while keeping animations silky and responsive.
- **9 interface languages & automated CI releases:** supports English, Deutsch, Español, Français, Português, Русский, हिन्दी, 日本語, and 简体中文, with automated GitHub Actions APK builds on version tags.

## Install

### Requirements
- Android TV / Google TV running **Android 9 (API 28) or newer** with Widevine DRM
- Up-to-date **Android System WebView** from Google Play (important on Android 9 TVs)
- Active Apple Music subscription and Apple ID

### Option 1 — Downloader app on TV (no computer)
1. Install **Downloader** (by AFTVnews) from Google Play on your TV and allow **Unknown sources** for it in TV Settings.
2. Enter the latest release URL:
   ```text
   https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk
   ```
3. Press **Install**, then **Open**.

### Option 2 — USB stick / LocalSend / Send Files to TV
1. Download [amtv.apk](https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk) on your phone or PC.
2. Send it to the TV and install via any TV file manager.

### Option 3 — ADB
```bash
adb connect <TV-IP>:5555
adb install -r amtv.apk
adb shell am start -n com.megarohas.amtv/com.megarohas.amtv.MainActivity
```

> Tip: Turn off **USB / Network debugging** on your TV once installation is complete.

## Remote Controls

| Key | Behavior |
|---|---|
| D-pad Arrows | Move across cards, rows, and the floating top pill bar |
| Left / Right at row ends | Jump to the previous / next top tab |
| OK | Play a track/station or open an album, playlist, or artist |
| Hold OK | Context menu (Play, Shuffle, Play Next, Play Last, Add to Library, Create Station) |
| Back | Navigate back through screens, return to Home, or leave the app |
| Hardware media keys | Play/Pause, Next, Previous, Seek anywhere in the app |

In **Now Playing**: press any key to wake the bottom controls; press **Left / Right** while controls are hidden to skip tracks; press **Down** to the progress bar and **Left / Right** to scrub in 10-second increments.

## Performance

Profiled live via Chrome DevTools Protocol (`tools/cdp.mjs`) on a **Xiaomi Mi TV 4A** (Android 9 / API 28, Amlogic `txlx`, Mali-450 MP3, 1 GB RAM, 720p):

| Metric | Measured on Mi TV 4A |
|---|---|
| Signed APK size | ~133 KB (zero external JARs/SDKs or native libraries) |
| GPU composited layers (Now Playing + lyrics) | 21 (reduced from 76) |
| Main-thread JS CPU during playback | ~4% |
| Style / Layout cost during playback | ~3% style / 0% layout |
| JS heap usage | ~17.4 MB |

Key optimizations behind those numbers:
- Multi-quadrant album-art color clouds and vignette are baked once per song into a single `96x54` canvas and drifted at ~10 Hz on a paused Web Animation (halting completely when paused or hidden).
- Eliminated hidden dot animations that caused Chromium overlap promotion across 45+ lyric lines, and removed offscreen `mask-image` FBO surfaces.
- Moved the progress scrubber onto a paused Web Animation to avoid repainting the bottom dock every tick.
- Removed animated `box-shadow` transitions on scrolling shelves and right-sized artwork requests for 720p (`1.4x`), cutting decoded image RAM roughly in half.

## Architecture & Security

```mermaid
flowchart LR
    Remote["TV Remote / Intents"] --> Native["MainActivity.java (WebView Shell)"]
    Native --> UI["Injected TV UI (Shadow DOM + SF Pro)"]
    UI --> MK["Apple MusicKit JS (music.apple.com)"]
    MK --> DRM["Widevine Audio Playback"]
    Native -.->|"Blocks analytics & motion video"| Filter["Request Filter (xp.apple.com, mvod)"]
```

- **Strict origin scope:** every network call stays on official `*.apple.com` / `*.itunes.apple.com` domains; Apple analytics (`xp.apple.com`) and hidden motion-artwork HLS video (`mvod.itunes.apple.com`) are blocked.
- **Direct Apple ID sign-in:** authentication runs on `idmsa.apple.com`. `res/raw/signin.js` only draws a focus outline and routes D-pad arrows — it never reads input values or intercepts keystrokes.
- **Minimal permissions:** only `INTERNET` and `ACCESS_NETWORK_STATE`, `android:allowBackup="false"`, and Widevine DRM (`RESOURCE_PROTECTED_MEDIA_ID`) granted exclusively to `*.apple.com`.

## Automation Intents

```bash
# Launch playback by Apple Music ID (ra.* station, pl.*/p.* playlist, album ID, i.* song)
adb shell am start -n com.megarohas.amtv/.MainActivity --es play ra.978194965

# Control active playback
adb shell am start -n com.megarohas.amtv/.MainActivity --es cmd next   # next | prev | pause | play | toggle | favorite | unfavorite
```

## Build from Source

No Gradle is used — the build invokes Android SDK tools directly (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`).

Requirements: **Android SDK** (`build-tools`, `platforms/android-34` or newer), **JDK 17+**, `adb`.

```bash
git clone https://github.com/Ambar-07/AppleMusic-For-Android-TV.git
cd AppleMusic-For-Android-TV
make                                   # builds build/amtv.apk
make install TV=192.168.1.50:5555      # installs via ADB
make start
```

Override SDK paths as needed: `make SDK=/path/to/sdk BT=$SDK/build-tools/36.0.0 PLATFORM=$SDK/platforms/android-34/android.jar`.

For persistent signing in GitHub Actions (`.github/workflows/release.yml`), optionally add repository secrets `SIGNING_KEYSTORE_B64`, `SIGNING_STORE_PASS`, `SIGNING_KEY_ALIAS`, and `SIGNING_KEY_PASS`.

## Troubleshooting

| Issue | Fix |
|---|---|
| Parsing error on Android 9 | Install `v1.1.0` or newer (built with `minSdkVersion="28"` and `d8 --min-api 28`). |
| Page does not load or no audio on Android 9 | Update **Android System WebView** in Google Play and verify the TV date/time. |
| Mouse pointer appears instead of TV UI | Press **Back** to exit Website mode and return to the TV UI. |
| Upgrade fails over an older APK | Uninstall the older build first if signed with a different keystore. |

## Acknowledgments

- **Shoutout to [megarohas](https://github.com/megarohas)** — creator of the original [megarohas/apple-music-android-tv](https://github.com/megarohas/apple-music-android-tv) project (MIT License). The core no-Gradle Android SDK pipeline, WebView MusicKit shell, D-pad focus engine, remote pointer, Apple ID sign-in helper, Widevine handling, and multi-language translation tables originated there. This repository builds upon that foundation with a redesigned visual identity, Android 9 support, native tvOS-inspired UI, Radio storefront fixes, and low-RAM Mali-450 optimizations.
- **Translations** — original French translation by [NeoNathoon](https://github.com/NeoNathoon).
- **Icons** — UI controls incorporate glyphs from [Material Icons](https://github.com/google/material-design-icons) (Apache License 2.0); see [NOTICE](NOTICE).

## License

[MIT](LICENSE) — original copyright notice preserved in [LICENSE](LICENSE).
