# Runic browser preview

Optional Chrome and Firefox extensions reuse Runic's Rust/WASM editor, icon, PDF engine,
Edit commands, forms and annotations. Only browser permissions, PDF routing and download
handling are JavaScript. This is the narrow exception to the repository's Rust-only
guideline needed for WebExtension APIs. No third-party product's code or artwork is used.

Automatic opening starts **off**. The toolbar button and link menu open Runic; the user
can allow individual sites. Browser settings optionally request HTTP/HTTPS site access
to recognize top-level, successful GET responses with `application/pdf`. Attachments,
POST responses and embedded PDFs remain with the browser. Runic fetches a second copy;
one-use URLs and sites requiring browser-specific authentication can fail. The original
viewer fallback bypasses Runic once for that tab. Local PDFs work without site access.

PDFs are processed locally. There is no analytics, document upload, native messaging
host, desktop control port or remote executable code. Save downloads a copy; it never
replaces a website's PDF. A cancelled/failed download retains its bytes and offers
Retry pending save. Keep the tab open until the download completes. The host also warns
on closing while a download is pending. Native fax, system printing and other desktop
integrations remain in desktop Runic. The existing browser editor has its own feature
limits; this preview does not claim desktop parity.

## Build on Windows

Use PowerShell 7, Node 24+, the repository's Rust toolchain and `wasm32-unknown-unknown`.
Owned inputs resolve relative to the source checkout's parent: `craft-fonts/` and
`dependencies/wasm-bindgen-0.2.129/wasm-bindgen.exe`. The bindgen CLI version matches
Cargo.lock; obtain the Windows MSVC release from the official wasm-bindgen repository.
Its input SHA-256 is `79e348c169d0c10c0b287647f1e753d0985353ca96800bc29be8f4261baf13e6`.
Retain both tool licences. No Trunk auto-download/cache is used.

```powershell
./packaging/browser/package.ps1 -Output F:/Projects/Lion-PDF/.build/browser-preview
```

The existing project helper routes Cargo, compiler intermediates, TEMP/TMP and caches
to owned D:/F: paths. Choose a new output directory. The command builds both WASM
binaries, generates all JS/snippets, verifies model hashes through `cargo xtask models`,
and packages notices for Runic, fonts, icons and OCR models. It emits two development
ZIPs, unpacked directories and SHA256SUMS.txt. `-SkipBuild` is for a separately verified
release WASM build only. Output and inputs must be active copies on D:/F:, not H:.

Checks: `node packaging/browser/test-browser.cjs`; `smoke-chrome.cjs` drives a dedicated
Chrome for Testing binary with a fresh profile; `smoke-firefox.cjs` drives geckodriver
on localhost:4447 with an isolated profile and a **temporary** addon. Neither uses a
personal browser profile or changes real PDF defaults. Screenshots are accompanied by
accessibility inspections. The Firefox Save As system dialog is a separate manual check.
`smoke-routing.cjs` grants only the local fixture site's optional permission after
startup, then checks automatic PDF opening, original-viewer bypass, attachment downloads
and POST exclusions. It also guards re-registering request filters after site access changes.

## Try the development bundles

Chrome: extract the Chrome ZIP, open `chrome://extensions`, enable Developer mode, choose
Load unpacked and select the directory containing manifest.json. Use a development
profile. Firefox: open `about:debugging#/runtime/this-firefox`, choose Load Temporary
Add-on and select the Firefox ZIP or its manifest.json. Temporary installation ends
when Firefox closes. These steps are for testing, not consumer installation.

## Optional consumer installation

The Windows packaging script accepts `-BrowserBundle <this package output>` and offers
separate, unchecked Chrome and Firefox preview setup choices. It installs the selected
bundle under Runic's own directory and opens a local guide after interactive Finish.
This keeps unpacked Chrome's required files out of a temporary build directory. Browser
confirmation still uses the developer steps above; Firefox installation remains temporary.

The owner currently has neither publishing account. Before the Windows installer can
offer ordinary installation, publish Chrome through the Web Store and obtain Mozilla
signing for Firefox (listed or unlisted). Then use the actual Chrome store ID and signed
Firefox artifact in an opt-in installer action. Browser confirmation is still required.
There are deliberately no invented store IDs, force-install policies or signing bypasses.
The current Windows installer is unchanged by this preview.

Official requirements: [Chrome external distribution](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions)
and [Firefox signing and distribution](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).
