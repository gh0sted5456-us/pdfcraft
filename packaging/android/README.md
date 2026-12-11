# Runic Android preview

A standalone Android 10+ app reuses the browser editor's Rust/WASM engine locally in
Android System WebView. Its phone interface has a document title, Save, a four-tool
touch bar and a document menu. The desktop tabs, sidebars and floating toolbar are
hidden only in explicit mobile mode. Desktop Runic and the browser extensions retain
their existing layout. Every editing button runs an existing registered command.
The small Java/HTML host is a scoped exception to the Rust-only/webview guideline:
it provides Android's file permissions and touch chrome while reusing the existing
Rust editor rather than duplicating its engine in another framework.

Open local PDFs through Android's file picker, share PDF attachments to Runic, or choose
Open web PDF for an HTTPS URL. Save uses Android's Create Document picker and retains
the prepared copy privately if the picker is cancelled or writing fails. Retry save
offers it again. A prepared save survives an app restart; ordinary unsaved editing
state can still be lost if Android kills the process. Multiple saved copies queue in
memory until each is stored. Save before switching apps or closing Runic.

Only INTERNET is requested; no broad storage permission is required. Web links are
downloaded with platform TLS validation, a five-redirect limit, timeouts and a 64 MiB
streamed cap. PDFs stay local. Login/one-use links may need downloading in a browser
and sharing to Runic. Plain HTTP links are refused. The editor's WebView can load only
bundled app assets and prepared local PDFs. Untrusted HTML never receives its native
bridge. External HTTPS links open a separate browser, if one is installed.

## Build

First produce the shared browser WASM bundle with `packaging/browser/package.ps1`.
Use PowerShell 7 and project-owned build prerequisites relative to the project root:

- `dependencies/jdk-17/jdk-17.0.21.1+2` (Microsoft OpenJDK 17.0.21.1+2).
- `dependencies/android-sdk-inputs/platforms-android-35/android-35/android.jar`.
- `dependencies/android-sdk-inputs/build-tools-35.0.0/android-15/`.

The platform and build tools come from Google's official repository XML, whose
checksums are verified before extracting. Pin source URLs, hashes and licences in the
project dependency manifest. The builder uses javac, D8, aapt2, jar, zipalign and
apksigner directly; it does not need Gradle, npm packages or another project's SDK.

```powershell
./packaging/android/package.ps1 `
  -WebBundle F:/Projects/Lion-PDF/.build/browser-preview/shared `
  -Output F:/Projects/Lion-PDF/.build/android-preview
```

All outputs and child TEMP/TMP are routed through the existing project helper to D:/F:.
The build runs save-state and bounded-file-copy regression checks, checks nested ZIP
asset paths, verifies APK signing and prints Android package metadata. Model, font,
icon and source notices travel inside the APK assets. Test-only Java classes are not
included in the app.

This APK is explicitly a **preview**, signed with a project-owned preview key and
non-debuggable by default. Use `-Debuggable` only for isolated emulator checks. The key stays in `dependencies/android-signing/`,
outside source control and public artifacts. Compatible updates require this same key; the builder refuses to generate a replacement and verifies its public certificate fingerprint. Do not use it as the production signing
identity. Production distribution needs the owner's long-lived signing arrangement,
current target-SDK/store checks and physical-device verification. No phone installation
or Play Store publication is performed by this change. Android System WebView must
support WebGL2 and WebAssembly; the first verified emulator uses Android 15/API 35.

The Android 15 emulator checks 360px portrait and 800px landscape layouts, 48px primary
controls, HTTPS open, touch ink, cancelled-save recovery across a process restart,
destination-picker save, local-file-picker reopen and blocked external scripts.
Screenshots include accessibility inspections. Physical phones/tablets, keyboard/form
entry, TalkBack, pen hardware, large PDFs, ordinary editing recovery and OEM file
providers still need device testing.

## GitHub downloads and updates

The Runic release workflow builds `Runic-<workspace-version>-android-preview.apk`
from the same source and shared WASM bundle as the Windows release. The APK is included
in release asset verification and SHA256SUMS.txt. CI requires the encrypted repository
secret `RUNIC_ANDROID_PREVIEW_KEYSTORE_B64`, containing the existing preview keystore.
The release job supplies it only to the APK build step; build outputs never include the key.

Install the newer APK over the existing app to preserve app data. Android still asks
for installation approval. This release does not add background download or silent
installation. Workspace major/minor/patch versions produce monotonically increasing
Android version codes, including the transition from the original 1.0.22 preview.