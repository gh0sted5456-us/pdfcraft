# Runic Android 1.0.23 preview 1

- Starts in Read mode so page swipes scroll instead of selecting text.
- Uses lighter page previews while moving, then restores full display resolution.
- Pauses toolbar polling during touch gestures and while the app is hidden.
- Keeps the existing signing identity, with an increased Android version code so this APK can update the earlier preview.
- Future tagged Runic releases include a signed Android APK and release checksums on GitHub.

Download `Runic-1.0.23-android-preview.apk` and install it over the earlier Runic preview. Android installation approval is required. There is no background or silent app updater.

Validation covers 141 canvas regressions, strict native UI/web linting, the release WASM build, Android version/signature checks, Java size/path boundaries, save-state regressions, and emulator web/local open, ink editing, cancel/retry/restart save recovery, portrait/landscape layout and remote-script isolation. A generated eight-page 300-DPI scan was checked at device pixel ratio 3; settled pages returned to full resolution with no raster errors. Software-emulator timings varied and do not establish a Galaxy speedup.

This remains a preview using Android System WebView. Physical Samsung Galaxy performance, TalkBack, pen hardware and OEM file providers still need verification. Play Store distribution and a production signing identity are not included.
