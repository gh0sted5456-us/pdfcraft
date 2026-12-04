# Lion PDF

Lion PDF is an independent PDF reader and editor maintained by @gh0sted5456-us.
It keeps Lion's classic interface, Glass theme, tool panes, and document workflows.
Selected upstream fixes are reviewed and incorporated without adopting the Craft frame.

This private candidate is **1.0.14 (restored.1)**, based on the verified Lion PDF
1.0.14 release. See [restoration notes](docs/lion-restoration-20261204.md) for
its exact baseline, selected fixes, and validation limits.

## Windows portable build

Extract the complete portable ZIP to a writable folder and run `pdfcraft.exe`.
Keep `portable.txt`, the `models` folder, and the license files beside it.
Portable mode keeps settings, logs, recovery data, and digital IDs in the
`PdfCraftData` folder next to the executable. Back up that folder if it contains
your settings or signing identities.

The archive also includes `pdfcraft-cli.exe` for document automation. Run it
with `--help` for supported commands. The automation server and the authenticated
local UI control channel are opt-in.

This candidate does not replace an installed copy or register a virtual printer.
The original update check is manual. Installing a public release through it may
replace the restored interface with a newer design.

## Document workflows

- Read, search, annotate, and fill PDFs.
- Organize, combine, split, rotate, and extract pages.
- Edit document content, apply redactions, and export documents.
- Work with forms, signatures, certificates, OCR, templates, and print production.
- Choose light, dark, system, or Glass appearance and arrange the existing tool panes.

Support varies with the document and feature; preserve your original files and
review the saved result for important work. Validation limits are recorded in the restoration report.

## Building this project

The relocatable working project includes the source checkout, pinned fonts,
pinned translation catalogs, and owned dependency inputs. On this workstation,
run Cargo through the parent `Invoke-Project.ps1` so build output, caches, and
temporary files stay on the active project drive. Windows packaging uses
`packaging/windows/package.ps1`.

The source is a Rust workspace. The desktop application is in `apps/pdfcraft`,
the CLI in `apps/pdfcraft-cli`, presentation in `crates/ui-egui`, and document
operations in `crates/engine`. The `docs` folder contains development and
feature documentation.

## Licenses and attribution

The application is available under [MIT](LICENSE-MIT) or
[Apache-2.0](LICENSE-APACHE). Original copyright and license notices are
preserved in [NOTICE](NOTICE), [ATTRIBUTION.md](ATTRIBUTION.md), and the
individual dependency and asset licenses. Bundled fonts, icons, models, and
other third-party materials retain their own licenses and credits.
