# 8KTube — Android APK build

This folder is a **build-ready Android WebView app** that wraps 8KTube.
It loads the UI from bundled `assets/` (works offline for the shell; YouTube still needs internet).

> ⚠️ This sandbox has no Android SDK, so the `.apk` can't be compiled here.
> Build it on your machine with Android Studio (free) — steps below.

## Option A — Android Studio (easiest, real .apk)

1. Install [Android Studio](https://developer.android.com/studio).
2. `File → Open` this `android/` folder.
3. Let it sync Gradle (it downloads the wrapper automatically).
4. `Build → Build Bundle(s) / APK(s) → Build APK(s)`.
5. Find the APK at `app/build/outputs/apk/debug/app-debug.apk`.
6. Transfer it to your phone and install (enable "Install unknown apps").

If you prefer the command line: `cd android && gradle wrapper` (once), then `./gradlew assembleDebug`.

## Option B — Bubblewrap / TWA (Google's official PWA→APK)

Turns the *hosted* PWA into a signed, Play-Store-eligible APK.

1. Replace `REPLACE_WITH_YOUR_HOST.e2b.app` in `twa-manifest.json` with your
   preview host (the `https://<port>-<sandbox>.e2b.app` URL you see in Arena).
2. `npx @bubblewrap/cli init --manifest https://YOUR_HOST.e2b.app/manifest.json`
3. `npx @bubblewrap/cli build`  → signed `app-release-bundle.aab` / `.apk`.

## Notes
- `minSdk 24` (Android 7.0+), `targetSdk 34`.
- All app logic lives in `assets/index.html` + `app.js` (shared with the web/PWA build).
- YouTube embeds require internet; the wrapper itself does not.
