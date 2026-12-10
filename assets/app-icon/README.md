# Runic application icon

The icon is an original angular R combining a folded document and a pen nib,
with ivory and teal on a midnight tile and true transparency outside it.
The same artwork is used in light, dark, system, and Glass appearance.

The canonical raster master is [runic-master.png](runic-master.png), 1254 × 1254.
[runic-generation.md](runic-generation.md) records the exact ImageGen prompt,
source provenance, and export checks. No upstream lion or other company logo
is used in the new artwork. The Windows PDF document icon remains the separately
licensed Lucide-based document outline; its ISC notice is preserved.

The artwork is contributor-original under the project's existing
[MIT](../../LICENSE-MIT) OR [Apache-2.0](../../LICENSE-APACHE) terms. Every shipped
image and derivative has its own SHA-256 entry in `ATTRIBUTION.toml`.

Existing asset filenames and application identifiers remain compatible:
`pdfcraft.ico` is the Windows application icon, `pdfcraft.icns` the macOS icon,
`pdfcraft-1024.png` the large raster, and the hicolor paths the Linux launchers.
The light and dark 256 px PNGs contain the same mark. The SVG files embed the
raster master and are not editable vector drawings.

`packaging/icons.sh` rebuilds the wrappers and platform exports from the owned
master. It requires the same resvg/Python tools as before; macOS iconutil is
needed only for native ICNS regeneration. This Windows session also prepared
and checked an ICNS container, but native macOS display was not exercised.
