# Changelog

## 1.0.0 - 2026-09-21

Expanded the workbench from image recognition and editing into a reviewed structure-to-search workflow with local correction evidence.

- Added Reaxys browser handoff for exact and substructure searches, with optional specified-stereochemistry matching, review gating and explicit external-sharing disclosure.
- Added reviewed MOL export and clipboard/manual-import fallback; queries that exceed the conservative link-length limit are not sent.
- Added local SQLite recognition provenance and append-only human-review snapshots, original-image retention and correction ZIP export.
- Added reviewer attribution, model version and weight fingerprints; edits to review metadata revoke confirmation.
- Added RDKit-based feedback audit, chemical-equivalence comparisons, conflicting-label exclusion and molecule/scaffold grouping identifiers.
- Added local DECIMER preservation and offline verification scripts, with third-party code and model license notices.
- Reworked the README around literature curation, molecular AI and human quality control.

Validation: 7 JavaScript tests, 11 Python tests including RDKit audit cases, production build, and desktop/mobile browser flow checks. Browser tests intercept Reaxys navigation; authenticated Reaxys result retrieval remains unverified. A locally restored DECIMER runtime recognized the generated aspirin example with Python socket connections blocked, not OS-wide network isolation.

This release does not include private research data, correction samples, model weights or a ready-made Python environment. It does not add automatic fine-tuning, embedded Reaxys results, PubChem/ChemSpider integration, or journal-specific layout. The project file schema remains compatible with v0.1.0; imported projects still require fresh human confirmation.

## 0.1.0

- Local image recognition with DECIMER and side-by-side visual correction in Ketcher.
- Paste, upload or drop a single chemical structure image.
- Automatically save the current workspace in browser IndexedDB.
- Export and reopen projects containing the image, recognition draft and corrected structure.
- Explicit human review status, revoked when the structure changes.
- Draft/reviewed SMILES export, source reference and review notes.
- Recognition result guards prevent delayed responses from overwriting a subsequently edited canvas.

Validation: production build, three project-state tests, four service tests, and browser workflow checks on desktop and narrow viewports. Real DECIMER 2.8.0 inference recognized the generated aspirin example. Browser regression tests use a fixed recognition response; they do not benchmark recognition accuracy. Editor and service checks ran on macOS; full fresh DECIMER installation on other platforms has not been validated.

This release distributes source code, not a hosted service or a prepackaged model runtime.
