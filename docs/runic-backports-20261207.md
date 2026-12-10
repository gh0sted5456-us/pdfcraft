# Runic document fixes and classic workflow additions — 2026-12-07

This branch builds on Runic 1.0.19, commit cd11a3a79f00247334a6e4bc47fa31fb9e9f4b6e.
It retains the classic Lion PDF fork-v1.0.14 interface (aed072b00fdc4952e23998437f4e11767f907a6f), Runic branding, and existing Edit menu.
The upstream review was pinned to storytold/pdfcraft main at 1c13cd68e97bca1b777a2c3c4c1f345999f141a5. Some of these fixes are newer than upstream stable v0.23.2.

## Included changes and provenance

| Upstream work | Result in Runic |
| --- | --- |
| #6766, 2679cf1863f9ef5ff36e703c1a204b617109f59b | Sanitization removes page thumbnails that could preserve earlier page content. |
| #5986, complete merged changes through ff8048e1ecdebaf982410d394fc3218100af5ac1 | Remove primary annotation/form actions, with bounded traversal, shared-array and cycle handling, and explicit refusal on incomplete sanitization. |
| #8646, d9926554ae5a87b5f2b9acd6350598234d85bf9b | Prune bookmarks pointing to removed pages while retaining useful headings and placeholders. |
| #8647, fae6ae474b122272dfff4f369f0f2f6263cfa7dd | Preserve indirect page-label properties and consistent traversal limits. |
| #9038, 02afcaabd2dce324d65740d4076ad2fb394301ec | Keep ordinary form widgets through XFA relayout. |
| #5978, complete merged changes through f7656de68b9582451f8c60162339b8365009cace | Respect copying and assembly restrictions when importing PDF watermarks, backgrounds and stamps. |
| #5964, complete merged changes through 9b7c01f953e94eecd725a0ff52e799806fcce0f2 | Refuse exhausted output names and report a per-file failure; additionally reuse Runic's atomic no-clobber publisher to protect concurrent conversion output. |
| #7766, e4f370cda3f051c39d26a0083300ac6cb79f5c4a | Add Text allocates font names without replacing existing fonts and reuses matching indirect resources. |
| #8604, 51d05efb63639c6c9e77db6053ce4543b80254b0 | Copy/paste prepared fields through Edit → Copy / Paste, Ctrl+C / Ctrl+V, and the form_copy_field automation tool. |
| #6507, 40c0271fba9d8b42276e2a9cb0706e5590c15132 | Exclude unselected pages before text extraction/diff and visual comparison; preserve multi-page change rectangles, report and mark behavior. |

These are selective backports, not an upstream merge. The newer Craft frame, Home community cards, promotional links, framework reorganization and dependency changes are excluded. Existing licensing and notices remain applicable.

## Prepared field workflow

In Prepare Form, select one or more widgets, use the existing Edit → Copy, then Edit → Paste. The copies receive free names, independent values and appearances, and become selected. One paste is one undo step. Repeated pastes on the same page move right and down by another 18 points; a first paste onto another page starts in place. PDF and view rotation are respected. Signature copies are blank.

Copying honors the source document's copying permission; pasting honors modification permission. Text editors and dialogs keep their existing clipboard handling. Clipboard text copied in another application prevents stale field pastes. Deleted copied widgets are skipped by object identity. Field properties and values are read when pasted, matching upstream behavior.

This is same-document copying. Cut and cross-document prepared-field paste are not included. Duplicate Field remains the existing shared-value operation; Paste creates a separate field.

The form model, engine edit/undo path, automation dispatch/schema, classic menu availability and keyboard handler were adapted together. Runic's script snapshot is invalidated after a paste, as it is for other field structure edits. A small double-precision page-coordinate helper preserves authored offsets without changing existing display geometry.

## Validation

The working qualification report records actual test results and candidate checks. Initial backport compile failures were corrected to use Runic's existing draw tuple, dialog state and form lifecycle APIs; no tests or validation checks were disabled. This document does not claim an upstream dependency audit, every application feature, every PDF producer, other operating systems, printing hardware, OCR corpora, or live certificate services were verified.

Restoration qualification also repairs two missing Runic translation keys (Arabic About and Simplified Chinese font-warning text), restores a spaced-path quoting fixture, and aligns the icon-count fixture with the retained 191-icon catalog. The Windows installer uses the Runic folder name; its metadata check verifies that identity. External dependency lock entries are unchanged; 40 workspace packages advance to 1.0.20.
