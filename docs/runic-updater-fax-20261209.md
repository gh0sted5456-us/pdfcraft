# Runic updater, security backports and fax preparation — 2026-12-09

This work starts at Runic 1.0.20 (`31a4cdd724e5bf15cc0bca3642224084ba3670f3`) and preserves the restored Lion PDF `.14` interface (`aed072b00fdc4952e23998437f4e11767f907a6f`). It does not merge the newer Craft frame or community UI.

## Upstream review

The previous review ended at `1c13cd68e97bca1b777a2c3c4c1f345999f141a5`. The new reviewed upstream tip is `bc6ae04d8e5e011e2ca7cc5b9f6c1b2ba720713b` (49 commits, including merges and follow-ups).

Included:

- `7fb8e7bf9ceac13115cc16162061b94a9d626906`: serde_json 1.0.154 → 1.0.157, the narrow lockfile fix for [RUSTSEC-2026-0650](https://github.com/RustSec/advisory-db/blob/main/crates/serde_json/RUSTSEC-2026-0650.md). No unrelated external dependency updates.
- Attachment/portfolio Mark-of-the-Web propagation: `021520c94224b66e754e48bc19de84c8848a1ae1`, `9231c7cde3af86ea5ed1c1cfcd0807de96a1a2ed`, `0c41390e95d4a1f0be54b87c2a766f05cdb2bc14`, `50a673edf269f1e4160200fbcbaac7ebb2f3e217`. Adapted to the classic document and picker lifecycle. Opened attachments retain the parent zone, nested attachments and a portfolio's initial document inherit it, Save/Split/Extract preserve it, closing the document releases it, and folder callbacks capture it before the source can close. Alternate data streams remain Windows-only and best effort on volumes supporting them.

Reviewed but not included in this release: native page-drop position handling (`d65f50d8b7a2988095564f61da78aba4ef92830a`); cross-page comment paste (`7931c289b97ef54f0ece12bf9ed63a568511e2e7` and follow-up); About copy-version behavior; pin-project-lite maintenance; OCR model add-on discovery and its follow-up hardening; Hebrew translation and browser idle changes. These need their own compatibility review or introduce features outside this updater/fax change. The earlier Runic 1.0.20 backports remain in place.

## Updater

Runic 1.0.20 published MSI/portable packages, while the assisted updater looked for an older combined EXE. The next release additionally publishes `Runic-<version>-windows-x64-setup.exe`, reusing the existing desktop-only bootstrapper with its embedded MSI. It installs no virtual printer.

The updater prefers that branded, exact-version GitHub asset, verifies its published size/SHA-256 and bounded HTTPS download, and selects only that desktop bootstrapper. Legacy combined/printer installers and raw MSI files are never selected for assisted installation. Portable installations continue to use the portable ZIP.

Help → Check for updates → Download now opens the existing Preferences → Updates workflow, with progress, verification and explicit Install update. Existing dirty-document, save/cancel, other-instance and restart-session protections remain. The helper must acknowledge readiness before documents close and waits for the actual parent process before installing. Installation failure still attempts to reopen the saved session. Windows Installer remains responsible for elevation; Runic restarts unelevated.

Updates preserve the current installation's `INSTALLFOLDER`, including custom drive/path names. Update downloads and restart sessions use a per-user private cache under the active temporary directory (using the configured user TEMP when an old process inherited a stale C: path). The cache refuses foreign access and reparse points and stays pinned against replacement during operations. The helper stages its MSI and logs there, and passes the same TEMP/TMP base to the restarted app. Success codes 0 and 3010 are accepted without forcing a reboot.

Runic 1.0.20 needs one manual MSI/setup upgrade to acquire the repaired asset selection. The new setup is also a normal downloadable installer. The release workflow builds and tests it, verifies the exact five-asset inventory, and retains checksum/source/tag/upload checks. Its timeout increases to 360 minutes because 1.0.20 took almost the entire previous 180-minute allowance.

## Build and regression reliability

The UI build script watched 11 optional translation overlay files that do not exist. Cargo consequently rebuilt the UI between test commands. It now watches existing overlay files and the overlay directory, so adding a locale still triggers a build. A release self-check refuses missing watched files or a missing directory watch, with negative and positive fixture checks. This is a local build fix, not an upstream backport.

The first parallel print run completed 52 tests and timed out in three mock-spooler tests. All 55 passed serially, and a full parallel rerun also passed; the prior 1.0.20 test binary passed its corresponding 53 tests. The release workflow serializes print integration because those tests touch shared Windows driver discovery. No test, assertion or validation was removed or ignored. The original failed logs and comparison runs are retained with qualification evidence.
## Fax

File → Fax uses the existing print preview, permissions, form-typing commit, selected/current/ranged pages, layout and print-ready PDF preparation.

- Windows/local or service printer: choose a configured queue whose name or description contains “fax”, then Continue to fax driver. The driver handles recipient entry, modem/server/service and transmission. An ordinary default printer is excluded. Differently named fax queues remain accessible through Print.
- Online service: choose Save as PDF, then Save PDF for online fax, and upload the prepared file on the chosen provider's website. This is explicit file preparation, not a direct API integration. No account, API token, upload, transmission, inbox, status tracking or delivery confirmation is implemented. Provider-specific integration awaits the owner's provider choice.

The registered `fax.dialog` command is available through the existing UI control command route. Headless PDF preparation continues to use the existing document printing/export automation; no tool silently sends a fax.

This machine currently has neither a Fax service nor a fax printer. Only queue discovery, page preparation, refusal behavior and the existing spooler boundary can be tested locally. Real fax hardware, driver recipient prompts, provider uploads and delivery require a configured service and an explicit recipient. No fax was sent during development.

## Storage and validation

The pre-change source/assets/configuration/Git/owned-input checkpoint is `H:/Project-Archives/Runic-Updater-Fax-Pre-20261209` (3,642 files, 803 directories; SHA-256 readback, source stability and Git fsck verified). The 59,317-file, 28,157,600,100-byte compiler cache was copied from F: to the owned `D:/BuildCache/LionPDF/runic-intermediate` cache, with complete SHA-256 readback and a stable source manifest before cutover. `F:/Projects/Lion-PDF/.build/intermediate` is its compatibility junction. The build router now permits approved default cache junctions and rejects defaults escaping the manifest's owned roots. Child TEMP/TMP and all project build outputs remain on D:/F:.

The qualification report records actual test/build/install results. Existing Windows profile/log writers and the OS-managed Windows Installer store on C: are not claimed to have migrated. Licensing and third-party notices are retained. Packages remain unsigned.
## Native candidate correction

The first tagged 1.0.21 candidate (`0a6a00fa9be81b98fe562b19fb943ba874e20621`, GitHub run `48386211933`) was not published. Native GUI review found that the inherited ordinary-printer empty-list notice widened the Fax settings column and clipped the page preview, duplicating Fax's own no-queue guidance. The notice is now limited to ordinary Print mode; the Fax regression checks that its own guidance appears without the generic notice. The candidate's source, tag, complete dependency cache, preview runtime/profile, screenshots/accessibility snapshots and cancelled build logs are preserved on H. Its tag/history were not rewritten. The corrected final release is 1.0.22.