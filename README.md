# Runic

Runic is an independent PDF reader and editor maintained by @gh0sted5456-us.
It restores the classic Lion PDF 1.0.14 interface and workflows, with its own
name and original icon. Selected upstream fixes are reviewed without adopting
the Craft frame or its community promotion.

The Windows release is **Runic 1.0.19**. See [release notes](https://github.com/gh0sted5456-us/pdfcraft/releases/tag/fork-v1.0.19) and
[restoration notes](docs/lion-restoration-20261204.md) for the verified baseline,
selective fixes, and validation limits. The [Runic branding notes](docs/runic-branding-20261204.md) cover the new name and icon.

## Windows portable build

Extract the complete ZIP to a writable folder and run `pdfcraft.exe`.
The application identifies itself as Runic. Keep `portable.txt`, the `models`
folder, and the license files beside it. Portable settings, logs, recovery data,
and digital IDs stay in `PdfCraftData` next to the executable. Back up that
folder if it contains settings or signing identities you need.

`pdfcraft-cli.exe` provides document automation; run it with `--help` for the
supported commands. Existing binary, data, document, and automation identifiers
remain compatible. Runic has a separate single-instance coordination namespace
so a launch cannot hand its PDFs to an older Lion/PdfCraft window.

The automation server and authenticated local UI control channel are opt-in.
The MSI upgrades compatible installations; the portable ZIP keeps its own settings. No virtual printer is bundled.
The update check is manual. Installing an older public build through that
feed may replace the restored interface; use reviewed Runic candidates.

## Document workflows

Read, search, annotate, fill, organize, combine, split, edit, redact, and export
PDFs. The restored tools also cover forms, signatures, certificates, OCR,
templates, and print production. Choose light, dark, system, or Glass appearance
and arrange the existing tool panes. Coverage varies with the document and
feature; preserve original files and review important saved results.

## Development

The source is a Rust workspace: the desktop app is in `apps/pdfcraft`, the CLI
in `apps/pdfcraft-cli`, presentation in `crates/ui-egui`, and document operations
in `crates/engine`. Use the parent `Invoke-Project.ps1` on this workstation so
builds, caches, compiler intermediates, and temporary files stay on the active
project drive. Windows packaging uses `packaging/windows/package.ps1`.

The original Runic icon master and generation prompt are in
`assets/app-icon/runic-master.png` and `assets/app-icon/runic-generation.md`.

## Licenses and attribution

The application is available under [MIT](LICENSE-MIT) or
[Apache-2.0](LICENSE-APACHE). Copyright, license, and attribution notices remain
in [NOTICE](NOTICE), [ATTRIBUTION.md](ATTRIBUTION.md), and the individual font,
icon, model, asset, and dependency license files.
