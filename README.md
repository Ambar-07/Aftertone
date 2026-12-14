<div align="center">

<img src="docs/icon.png" width="84" alt="Apple Music for Android TV icon">

# Apple Music for Android TV

**An unofficial, ultra-lightweight (~133 KB) Apple Music client for Android TV 9+ and Google TV — built with a native Apple TV-inspired UI, `SF Pro` typography, flowy album-art backgrounds, and synced lyrics.**

[![Download APK](https://img.shields.io/github/v/release/Ambar-07/AppleMusic-For-Android-TV?label=Download%20APK&color=fa233b&style=for-the-badge)](https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk)
&nbsp;
[![Android 9+](https://img.shields.io/badge/Android-9%2B%20(API%2028)-2c2c2e?style=for-the-badge)](AndroidManifest.xml)
&nbsp;
[![License: MIT](https://img.shields.io/badge/License-MIT-2c2c2e?style=for-the-badge)](LICENSE)

[Download & Install](#download--install) · [Screenshots](#screenshots) · [What We Built](#what-we-built--improved) · [Performance](#performance-on-low-end-hardware) · [Security & Privacy](#security--privacy) · [Build](#build-from-source)

<img src="docs/screenshots/now_lyrics.jpg" width="840" alt="Now Playing with synced lyrics and flowy album-art color mesh">

</div>

---

Under the hood, this app runs Apple's official web player ([music.apple.com](https://music.apple.com)) inside an Android WebView and layers a D-pad-first tvOS-inspired interface over it. Playback, Widevine DRM, and sign-in stay directly with Apple.

> Requires an active Apple Music subscription. This project is not affiliated with or endorsed by Apple Inc.

## Screenshots

| | |
|---|---|
| ![Now Playing Carousel](docs/screenshots/now_controls.jpg) | ![Synced Lyrics](docs/screenshots/now_calm.jpg) |
| **Now Playing (Carousel)** — 3-cover showcase with symmetrical transport controls and full-width scrubber | **Now Playing (Lyrics)** — bold `SF Pro` synced lyrics over a flowy album-art color mesh |
| ![Browse](docs/screenshots/browse.jpg) | ![Radio](docs/screenshots/radio.jpg) |
| **Browse** — floating glass navigation pill, editorial spotlights, and charts | **Radio** — Apple Music 1, Hits, Country, and live shows across storefronts |
| ![Album Detail](docs/screenshots/album.jpg) | ![Settings](docs/screenshots/settings.jpg) |
| **Album** — ambient artwork glow, Play/Shuffle controls, and clean tracklist | **Settings** — centered frosted tvOS card layout |

## What We Built & Improved

Building on top of [megarohas/apple-music-android-tv](https://github.com/megarohas/apple-music-android-tv), this edition brings Android 9 support, a native Apple TV-inspired UI overhaul, and deep GPU/RAM tuning for 1 GB RAM TVs:

- **Android 9 (API 28) compatibility** — lowered `minSdkVersion` and `d8 --min-api` from 29 to 28 so older 32-bit ARM Android TVs (such as Xiaomi Mi TV 4A) install and run cleanly without package parsing errors.
- **Native Apple TV-inspired UI** — floating glass navigation pill, Top Picks cards with category eyebrows and color-matched footers, clean text-only Library pills, frosted grouped Settings, search icon inside the search bar, a minimal fast-lifting launch screen, and a refined TV launcher banner.
- **Real Apple `SF Pro` typography** — wired the entire UI and lyrics into Apple's variable `SF Pro` font loaded by `music.apple.com` with tight optical display tracking instead of falling back to Roboto.
- **Redesigned Now Playing & synced lyrics** — 3-cover artwork carousel (previous, current, next) with directional slide transitions, symmetrical controls (Favorite, Shuffle, Previous, Play/Pause, Next, Repeat, Lyrics) with active indicator dots, full-width scrubber with elapsed/remaining time, a flowy album-art color mesh background, glowing word- and line-synced lyrics with intro dots, and album thumbnails in Up Next.
- **Tuned for 1 GB RAM / Mali-450 TVs** — profiled live on a Mi TV 4A and cut GPU composited layers by ~72% (76 down to 21), eliminated lyric overlap layers and offscreen mask FBOs, baked the flowy color mesh into a single GPU-drifted canvas, moved scrubber updates to a paused Web Animation, removed animated `box-shadow` repaints, right-sized 720p artwork bitmaps, and fixed Radio tab loading on international storefronts (such as India).
- **Automated APK releases** — added a GitHub Actions workflow that builds, verifies (`apksigner`), and publishes signed APKs on version tags, with optional persistent signing keystore secrets.

## Performance on Low-End Hardware

Measured via Chrome DevTools Protocol (`tools/cdp.mjs`) on a **Xiaomi Mi TV 4A** (Android 9 / API 28, Amlogic `txlx`, Mali-450 MP3, 1 GB RAM, 720p):

| Metric | Measured on Mi TV 4A |
|---|---|
| APK size | ~133 KB (zero external SDKs or native `.so` libs) |
| GPU composited layers (Now Playing + lyrics) | 21 (reduced from 76) |
| Main-thread JS CPU while playing | ~4% |
| Style / Layout overhead while playing | ~3% style / 0% layout |
| JS heap footprint | ~17.4 MB |

## Security & Privacy

- **Zero third-party servers or SDKs:** every network request goes strictly to official `*.apple.com` / `*.itunes.apple.com` hosts, and Apple's own web analytics (`xp.apple.com`) and hidden motion-artwork videos are blocked.
- **Credentials stay with Apple:** sign-in happens directly on `idmsa.apple.com`. `res/raw/signin.js` only draws a focus ring and navigates fields with the D-pad — it never reads input values or intercepts keystrokes.
- **Minimal Android permissions:** only `INTERNET` and `ACCESS_NETWORK_STATE`, with `android:allowBackup="false"`. Widevine DRM (`RESOURCE_PROTECTED_MEDIA_ID`) is granted exclusively to `*.apple.com`.
- **Small auditable codebase:** 2 plain Java files + 7 unminified JS files, built directly from source with Android SDK tools.

## Download & Install

Download the latest APK from [GitHub Releases](https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk):

- **Downloader app on TV:** install Downloader from Google Play, allow Unknown Sources for it, and enter `https://github.com/Ambar-07/AppleMusic-For-Android-TV/releases/latest/download/amtv.apk`.
- **USB / LocalSend / Send Files to TV:** transfer `amtv.apk` to the TV and open it with a file manager.
- **ADB:**

```bash
adb connect <TV-IP>:5555
adb install -r amtv.apk
adb shell am start -n com.megarohas.amtv/com.megarohas.amtv.MainActivity
```

> Tip: If you are on Android 9, update **Android System WebView** from Google Play first for best compatibility and Widevine playback. Turn off **USB / Network debugging** on your TV after installing via ADB.

## Requirements

- An Android TV / Google TV device running **Android 9 (API 28) or newer** with Widevine DRM.
- Up-to-date **Android System WebView** from Google Play.
- An active Apple Music subscription and Apple ID.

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

## FAQ & Troubleshooting

| Question / Issue | Answer |
|---|---|
| Parsing error on Android 9 | Install `v1.1.0` or newer (built with `minSdkVersion="28"` and `d8 --min-api 28`). |
| Page fails to load or no audio on Android 9 | Update **Android System WebView** in Google Play and verify the TV date/time is accurate. |
| Pointer appears instead of the TV UI | Press **Back** to return from Website mode to the TV interface. |
| Upgrading between releases fails | Uninstall the older build first if the new APK was signed with a different key. |

## Build from source

No Gradle is required. The build invokes Android SDK tools directly (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`).

Requirements: **Android SDK** (`build-tools`, `platforms/android-34` or newer), **JDK 17+**, `adb`.

```bash
git clone https://github.com/Ambar-07/AppleMusic-For-Android-TV.git
cd AppleMusic-For-Android-TV
make                                   # builds build/amtv.apk
make install TV=192.168.1.50:5555      # installs over ADB
make start
```

Paths can be overridden, for example: `make SDK=/path/to/sdk BT=$SDK/build-tools/36.0.0 PLATFORM=$SDK/platforms/android-34/android.jar`.

For persistent signing in GitHub Actions releases, optionally configure repository secrets `SIGNING_KEYSTORE_B64` (base64-encoded keystore), `SIGNING_STORE_PASS`, `SIGNING_KEY_ALIAS`, and `SIGNING_KEY_PASS`.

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
| `res/raw/tv_i18n.js` | Interface translations (9 languages) |
| `res/raw/tv_core.js` | Floating nav shell, focus engine, ambient glow, MusicKit API helpers |
| `res/raw/tv_screens.js` | Home, Browse, Radio, Library, Search, Settings, and detail pages |
| `res/raw/tv_player.js` | Now Playing carousel, single-layer flowy color mesh, synced lyrics, GPU scrubber |
| `res/raw/signin.js` | D-pad focus helper for Apple's sign-in popup (presentation only; never reads typed values) |
| `res/raw/brand.js` | Optional icon and font overrides |
| `tools/cdp.mjs` | Chrome DevTools helper for live hot-reloading and profiling over ADB |

## Credits & Shoutout

- **Huge shoutout to [megarohas](https://github.com/megarohas)** — creator of the original [megarohas/apple-music-android-tv](https://github.com/megarohas/apple-music-android-tv) project (MIT License). All core foundations — the no-Gradle Android SDK build, WebView MusicKit architecture, D-pad focus engine, remote pointer, Apple ID sign-in helper, Widevine handling, and multi-language tables — were originally built by them. This repository builds upon and extends that work for Android 9 devices, low-RAM Mali GPUs, and a closer native Apple TV look and feel.
- **Translations** — original French translation by [NeoNathoon](https://github.com/NeoNathoon).
- **Icons** — built with [Material Icons](https://github.com/google/material-design-icons) (Apache License 2.0); see [NOTICE](NOTICE).

## License

[MIT](LICENSE) — original copyright notice preserved in [LICENSE](LICENSE).
