# Apple Music for Android TV

An unofficial Apple Music client for Android TV and Google TV (including Android 9 devices such as Xiaomi Mi TV 4A), designed around a native Apple TV-style interface and full D-pad remote control.

Under the hood, it runs Apple's official web player ([music.apple.com](https://music.apple.com)) inside an Android WebView and layers a lightweight TV UI on top. Playback, Widevine DRM, and sign-in stay directly with Apple.

> Requires an active Apple Music subscription. This project is not affiliated with or endorsed by Apple Inc.

<p align="center">
  <img src="docs/screenshots/now_lyrics.jpg" width="820" alt="Now Playing with synced lyrics and flowy album-art color mesh">
</p>

## Screenshots

| | |
|---|---|
| ![Now Playing Carousel](docs/screenshots/now_controls.jpg) | ![Synced Lyrics](docs/screenshots/now_calm.jpg) |
| **Now Playing (Carousel)** — 3-cover showcase with symmetrical transport controls and full-width scrubber | **Now Playing (Lyrics)** — bold `SF Pro` synced lyrics over a flowy album-art color mesh |
| ![Browse](docs/screenshots/browse.jpg) | ![Album Detail](docs/screenshots/album.jpg) |
| **Browse** — floating glass navigation pill, editorial spotlights, and charts | **Album** — ambient artwork glow, Play/Shuffle controls, and clean tracklist |
| ![Settings](docs/screenshots/settings.jpg) | ![Synced Lyrics with Controls](docs/screenshots/now_lyrics.jpg) |
| **Settings** — centered frosted tvOS card layout | **Playback Controls** — Favorite, Shuffle, Previous, Play/Pause, Next, Repeat, and Lyrics |

## What We Built & Improved

Building on top of [megarohas/apple-music-android-tv](https://github.com/megarohas/apple-music-android-tv), this edition adds Android 9 compatibility, a full Apple TV-inspired UI overhaul, and deep GPU/RAM optimizations for budget Android TVs:

- **Android 9 (API 28) compatibility** — lowered `minSdkVersion` and `d8 --min-api` from 29 to 28 so older 32-bit ARM TVs like Xiaomi Mi TV 4A install and run cleanly without package parsing errors.
- **Native Apple TV-inspired UI** — redesigned the entire interface with a floating glass navigation pill, Top Picks hero cards with category eyebrows and color-matched footers, clean text-only Library filters, frosted grouped Settings, a search icon inside the search bar, a minimal fast-lifting launch screen, and a refined TV launcher banner.
- **Real Apple `SF Pro` typography** — wired the UI and lyrics into Apple's variable `SF Pro` font loaded by `music.apple.com` with optical display tracking instead of falling back to Roboto.
- **Redesigned Now Playing & synced lyrics** — added a 3-cover artwork carousel (previous, current, next) with directional slide transitions, symmetrical transport and toggle controls (Favorite, Shuffle, Previous, Play/Pause, Next, Repeat, Lyrics) with active indicator dots, a full-width scrubber with elapsed/remaining timestamps, a flowy album-art color mesh background, glowing word- and line-synced lyrics with intro dots, and album thumbnails in Up Next.
- **Tuned for 1 GB RAM / Mali-450 TVs** — profiled live on a Mi TV 4A and cut GPU composited layers by ~72% (76 down to 21) by baking the flowy background and vignette into a single 96x54 GPU-drifted canvas, eliminating lyric overlap layer promotion and offscreen mask FBOs, moving scrubber updates to a paused Web Animation, removing animated `box-shadow` repaints, right-sizing 720p artwork bitmaps, stripping dead icon-scraping code, and adding a Radio tab fallback for the India storefront.
- **Automated APK releases** — added a GitHub Actions workflow that builds, verifies (`apksigner`), and publishes signed APKs automatically on version tags.

## Features

- **Android 9+ support (API 28+)** — works on older 32-bit ARM Android TVs such as Mi TV 4A (Android 9) as well as modern Android TV / Google TV devices.
- **Native Apple TV-inspired UI** — floating glass navigation pill, Top Picks cards with category eyebrows and color-matched footers, clean text-only Library filters, frosted grouped Settings, and Apple's `SF Pro` variable typography.
- **Now Playing** — 3-cover artwork carousel (previous, current, next queue items) with slide transitions, symmetrical transport and toggle controls (Favorite, Shuffle, Previous, Play/Pause, Next, Repeat, Lyrics), full-width scrubber with elapsed/remaining time, and a flowy album-art color mesh background.
- **Synced lyrics** — bold full-screen word-synced and line-synced lyrics with soft vertical fade masking, pulsing instrumental indicator, and Up Next fallback with artwork thumbnails.
- **Lightweight for low-power TVs** — zero external libraries or native binaries (~133 KB APK), GPU-composited animations that pause automatically when idle, debounced browsing ambient glow, and blocked background analytics/motion artwork.
- **Nine interface languages** — English, Deutsch, Español, Français, Português, Русский, हिन्दी, 日本語, and 简体中文.
- **Voice and automation intents** — trigger playback or transport commands over ADB or voice remotes.

## Download & Install

Download the latest APK from [GitHub Releases](https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk):

- **Downloader app on TV:** open Downloader and enter `https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk`.
- **USB / LocalSend / Send Files to TV:** transfer `amtv.apk` and open it with a file manager on the TV.
- **ADB:**

```bash
adb connect <TV-IP>:5555
adb install -r amtv.apk
adb shell am start -n com.megarohas.amtv/com.megarohas.amtv.MainActivity
```

## Requirements

- An Android TV / Google TV device running **Android 9 (API 28) or newer** with Widevine DRM.
- Up-to-date **Android System WebView** from Google Play (recommended for Android 9 devices).
- An active Apple Music subscription and Apple ID.

## Build from source

No Gradle is required. The build uses Android SDK command-line tools directly (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`).

Requirements: **Android SDK** (`build-tools`, `platforms/android-34` or newer), **JDK 17+**, `adb`.

### macOS / Linux

```bash
git clone https://github.com/Ambar-07/AppleMusic-For-Android-TV.git
cd AppleMusic-For-Android-TV
make                                   # builds build/amtv.apk
make install TV=192.168.1.50:5555      # installs over ADB
make start
```

Paths can be overridden, for example: `make SDK=/path/to/sdk BT=$SDK/build-tools/36.0.0 PLATFORM=$SDK/platforms/android-34/android.jar`.

### Windows (PowerShell)

1. Ensure the Android SDK (`build-tools` and `platforms\android-34` or newer) and JDK 17+ are installed.
2. Run `aapt2 compile`, `aapt2 link`, `javac -source 8 -target 8 -parameters`, `d8 --release --min-api 28`, package `classes.dex` into the APK, `zipalign -f -p 4`, and sign with `apksigner sign`.
3. Install onto your TV via ADB:

```powershell
adb connect <TV-IP>:5555
adb install -r build\amtv.apk
adb shell am start -n com.megarohas.amtv/com.megarohas.amtv.MainActivity
```

## Remote controls

| Button | Action |
|---|---|
| Arrows (Up / Down / Left / Right) | Navigate cards, rows, and the floating top bar. |
| Left / Right at row edges | Switch to the previous / next tab. |
| OK | Play a track or station, or open an album, playlist, or artist. |
| Hold OK | Context menu: Play, Shuffle, Play Next, Play Last, Add to Library, Create Station. |
| Back | Step back through screens, return to Home, or exit the app. |
| Media keys (Play/Pause, Next, Previous) | Control playback from anywhere in the app. |

In **Now Playing**:

| Button | Action |
|---|---|
| Any key | Wake the bottom transport controls and progress bar. |
| Left / Right (while controls are hidden) | Skip to previous / next track. |
| Down to progress bar, then Left / Right | Scrub in 10-second steps. |

## ADB & automation intents

```bash
# Start a station, playlist, album, or library track
adb shell am start -n com.megarohas.amtv/.MainActivity --es play ra.978194965
adb shell am start -n com.megarohas.amtv/.MainActivity --es play pl.<playlist-id>

# Control playback
adb shell am start -n com.megarohas.amtv/.MainActivity --es cmd next        # next | prev | pause | play | toggle
adb shell am start -n com.megarohas.amtv/.MainActivity --es cmd favorite
adb shell am start -n com.megarohas.amtv/.MainActivity --es cmd unfavorite
```

## Code layout

| Path | Purpose |
|---|---|
| `src/com/megarohas/amtv/MainActivity.java` | WebView shell, minimal splash screen, remote key routing, intents, request filter |
| `src/com/megarohas/amtv/Cursor.java` | On-screen pointer for website mode |
| `res/raw/page.js` | WebView patches and local auth diagnostics |
| `res/raw/tv_i18n.js` | Interface translations |
| `res/raw/tv_core.js` | Floating nav shell, focus engine, ambient glow, MusicKit API helpers |
| `res/raw/tv_screens.js` | Home, Browse, Radio, Library, Search, Settings, and detail pages |
| `res/raw/tv_player.js` | Now Playing carousel, flowy album-art color mesh, synced lyrics, scrubber |
| `res/raw/signin.js` | D-pad focus helper for Apple's sign-in popup (presentation only; never reads typed values) |
| `res/raw/brand.js` | Optional icon and font overrides |
| `tools/cdp.mjs` | Chrome DevTools helper for live hot-reloading over ADB |

## Credits & Shoutout

- **Huge shoutout to [megarohas](https://github.com/megarohas)** — creator of the original [megarohas/apple-music-android-tv](https://github.com/megarohas/apple-music-android-tv) project (MIT License). All core foundations — the no-Gradle Android SDK build, WebView MusicKit architecture, D-pad focus engine, remote pointer, Apple ID sign-in helper, Widevine handling, and multi-language tables — were originally built by them. This repository builds upon and extends that work for Android 9 devices and a closer native Apple TV look and feel.
- **Translations** — original French translation by [NeoNathoon](https://github.com/NeoNathoon).
- **Icons** — built with [Material Icons](https://github.com/google/material-design-icons) (Apache License 2.0); see [NOTICE](NOTICE).

## License

[MIT](LICENSE) — original copyright notice preserved in [LICENSE](LICENSE).
