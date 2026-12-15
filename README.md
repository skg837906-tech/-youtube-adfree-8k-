# 8KTube — 8K / HDR YouTube player

A clean, distraction-free YouTube player built on the official IFrame Player API
(privacy-enhanced `youtube-nocookie.com` domain). Requests the highest quality
the source supports (8K / HDR badges), minimizes buffering, and shows live
buffer health.

## Install on your phone (no build needed) — PWA

The app is a **Progressive Web App**. On your phone:

1. Open the preview URL in **Chrome** (Android) or Safari (iOS):
   `https://<port>-<sandbox>.e2b.app` — the HTTPS preview link shown in Arena.
2. Android: tap **⋮ → "Install app" / "Add to Home Screen"**.
   iOS: tap **Share → "Add to Home Screen"**.
3. It now opens fullscreen from your home screen like a native app.

## Build a real Android APK

See [`android/README.md`](android/README.md). The `android/` folder is a
build-ready WebView project (open in Android Studio → Build APK), or wrap the
hosted PWA with Bubblewrap/TWA.

## Honest notes

- **8K / HDR** appear only when the *source video* is 8K/HDR — a player can't
  upscale a 1080p upload. YouTube also caps embed quality on some videos.
- **Zero buffering** can't be guaranteed by any client; it depends on your
  bandwidth and YouTube's CDN. The player minimizes it and shows buffer health.
- **"No ads"**: YouTube's official embeds still serve ads, and stripping them
  client-side violates YouTube's Terms of Service. This is a clean, tracking-
  reduced wrapper — for genuine ad-free use YouTube Premium.

## Files

- `index.html` / `styles.css` / `app.js` — the player
- `manifest.json` / `sw.js` / `icon-*.png` — PWA
- `android/` — build-ready APK project + Bubblewrap manifest
- `tools/gen_icons.py` — regenerates the PNG icons
