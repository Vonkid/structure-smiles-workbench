# Changelog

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
