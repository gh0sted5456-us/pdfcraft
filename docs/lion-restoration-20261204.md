# Lion PDF restoration — 2026-12-04

The baseline is Lion PDF **1.0.14**, tag `fork-v1.0.14`, commit
`aed072b00fdc4952e23998437f4e11767f907a6f` (released November 27, 2026).
This is the last published Lion release before adoption of the Craft frame.
The older `fork-v0.14.0` is a different release line and is not this baseline.

Lion PDF 1.0.15 is tag `pdfcraft-v1.0.15`, commit
`c188db5f06d44241cef292211d0f58f4c8d3a508`. Its release notes identify
PR #23, merge `1c5b5ff56`, as the Craft interface adoption. The integration
starts at `ce31707a2` and `cf1f41583`, followed by the Lion feature/theme ports
through `ee54724ab`. The restoration branches from the exact .14 tree,
so none of that UI replacement is included. Existing .14 fixes, document
workflows, Glass settings, tool panes, menus, and engine integrations remain.

Published evidence:
- https://github.com/gh0sted5456-us/pdfcraft/releases/tag/fork-v1.0.14
- https://github.com/gh0sted5456-us/pdfcraft/releases/tag/pdfcraft-v1.0.15
- https://github.com/gh0sted5456-us/pdfcraft/pull/23

Both published portable ZIPs were downloaded to the H: recovery archive and
verified against GitHub's asset SHA-256 digests:
- .14: `7d0dd7467475eceb0aec4811c58215445749a7b5d3c2de457956d339e116e4ae`
- .15: `5af82f4c76f1926de31514f57226fa19e33e78729fe8dd559bcf6cf2489f59a4`

## Selective fixes

The two changes to `crates/platform/src/zone.rs` are taken unchanged from:
- `19391d5a022cc3352e25d871d32df75aef9d49f3`, upstream #8622
  (original upstream `59cd00129c020001bdd45d976f42b40dc7c65c8d`): do not
  create a missing attachment destination when writing its Windows zone.
- `ee54724ab692386493f0d4c1b86be2cf00d10b0b`, original upstream
  `59f87982005fd43fd2e2fd21b3b1961d4fc859c9`: hold the target open without
  delete sharing while writing the zone, preventing a delete/rename race.

The session regression correction `acf744c0a8a8a4765712c2b10ca18f088c77a9b8`
waits for all asynchronous file opens before selecting the saved front tab.
It changes the test, not the application's session behavior.

The missing-target regression was run against the original .14 code and
failed, then passed with the fix. The pre-stamp platform suite passed:
58 tests, one pre-existing ignored test. Further validation is recorded in
`F:/Projects/Lion-PDF/.build/` and the final validation report.

## Independent interface

At the owner's request, the Home community card, upstream web/Discord/GitHub
commands and links, title-bar community button and its preference, About
community/contributor/model promotion, and CLI help/version promotion are
removed. Legacy `show_community` settings cannot restore them. The remaining
Home and About surfaces identify Lion PDF. License, NOTICE, and attribution
files remain intact; source and dependency identifiers retain compatibility.

Tests that previously asserted community promotion are replaced with guards
against its return on Home, Help, About, and legacy-settings restoration.
The About layout test still checks centering at normal and narrow widths.
The translation inventory no longer enumerates removed community-credit controls.
Title-bar overlap/scrolling tests now use the existing Keyboard shortcuts
button as their boundary. The popup resize/persistence test now exercises
Page Edge Shadows instead of the removed community setting.

## Build and storage

Active source and all owned inputs are under `F:/Projects/Lion-PDF`.
Invoke Cargo through `Invoke-Project.ps1`; its existing helper routes targets,
intermediates, package caches, and child TEMP/TMP to the project. The parent
`.cargo/config.toml` also supplies the owned translation checkout.
Fonts use the same `b076417b5880bd4154bd22f00695b1d28c6bea83` input as .14's
release workflow; translations use `866aff71dd63d8369eb100b9c432b5af1400c22a`.
Exact Cargo.lock sources are in the project's own `.build/cargo-home` and
resolve offline. Standard cargo-vendor cannot represent two locked Craft
packages with the same name/version from different revisions; the owned
source cache is retained and included in the final restorable archive.

The application version is stamped `1.0.14`, with the existing compile-time
build label `restored.1`. This is a private portable candidate, not a public
release. The original updater is manual; installing an offered public
release may restore the Craft interface. No update is installed automatically.

The original H: snapshots and accepted published candidates remain unchanged.
Recovered history and initial-investigation work were preserved on H: with
bundle verification, SHA-256, and source-stability checks before checkout.
No installed application or user settings are replaced by this work.

## Qualified restoration checks

138 selected tests passed: 46 interface/document-link checks, 1 saved-session check,
1 tab-layout check, 6 popup/draft/persistence checks, 4 CLI-help checks,
22 engine link/catalog checks, and 58 Windows platform checks. The existing
public timestamp-service test remains ignored; no test was newly ignored.
Strict Clippy across the four affected packages and all their targets, formatting,
assets, layering, and parity gates passed. The native document round trip and
Home/About accessibility and visual inspection passed. The offline restore
resolved all 1,012 external packages from an isolated restored cache without
changing versions. Full workspace tests, other operating systems, real printers,
live timestamp/signing services, and complete OCR workflows were not exercised.

The old engine test of upstream community URL constants was updated to guard
against exposing those removed commands in the shared catalogue.
