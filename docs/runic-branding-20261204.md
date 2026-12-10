# Runic branding — 2026-12-04

Runic retains the qualified Lion PDF 1.0.14 restoration at commit
`32feb87a4b5d53fa7acb71eb5de8896914843b1d`, based on release
`fork-v1.0.14` (`aed072b00fdc4952e23998437f4e11767f907a6f`).
The Craft-frame adoption in 1.0.15 remains excluded. The earlier restoration
and its complete Git history were copied to H: with per-file SHA-256,
source-stability checks, and empty Git-directory preservation before this phase.

The application name, Home/About, dialogs, CLI identity, MCP title/instructions,
Windows product/shortcut/installer labels, Linux launcher name, and web/macOS
display metadata now say Runic. The original R/document/pen icon replaces the
lion in the application, launcher, taskbar, and signature-mark presentation.
The exact generation prompt and source provenance are in
`assets/app-icon/runic-generation.md`; the original master is
`assets/app-icon/runic-master.png`. Its derived PNG/ICO/ICNS/SVG assets each
have current attribution and SHA-256 entries. The SVG is an embedded raster,
not an editable vector master. Native macOS display has not been tested.

The existing binary, data-folder, document, protocol, and package identifiers
remain compatible. Windows and Unix launch coordination use a Runic-specific
folder, preventing handoff to an older Lion/PdfCraft process. Development
previews use portable mode and a private F: LOCALAPPDATA folder. No installed
application, saved PDF, digital ID, provider account, or user settings are changed.

Thirty-five owned translation overlays were compared byte-for-byte against
the archived restoration after substituting only `Lion PDF` with `Runic` and
normalizing line endings. Their authors and licenses remain intact and their
checksums were refreshed. Shared pinned translation inputs remain unchanged.
Some older shared English text keys acquire new Runic wording and retain the
normal English fallback when a matching translation is absent.

The earlier 138 selected regression tests, strict Clippy, formatting, assets,
layering, parity, native round trip, visual/accessibility checks, and isolated
offline restore qualified the restoration. Runic-specific checks and the final
package validation are recorded in the final validation report. Public TSA
access, real printers, full OCR/signing workflows, screen-reader behavior,
other operating systems, and full workspace tests remain outside this run.

Required copyright, license, font/model/icon notices, and the attribution
inventory stay in the distribution. The new identity does not publish or
install anything. The existing manual update feed should be used only for
reviewed Runic candidates because a public build may carry another interface.
