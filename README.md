# Structure SMILES Workbench

[v1.0.0](https://github.com/Vonkid/structure-smiles-workbench/releases/tag/v1.0.0) | [Release notes](docs/releases/v1.0.0.md) | [Changelog](CHANGELOG.md)

> **[MIT + NO CLAUDE](LICENSE)** · Please do not give Claude or Claude Code access to this repository or submit its contents to Anthropic services. [Access request](CLAUDE.md)

**Turn chemical structures from papers into reviewed SMILES for literature curation and molecular AI.**

Structure SMILES Workbench is a local, source-available tool for chemical structure digitization. It uses DECIMER to recognize a cropped 2D structure from a paper, scheme, figure or screenshot, then lets you check and correct it in Ketcher while keeping the source image in view.

The result is a reviewed SMILES representation that can be organized, shared and passed to cheminformatics or molecular AI workflows. No account or paid recognition API is required.

```text
Chemical image -> AI recognition -> Human review -> Reviewed SMILES -> Optional Reaxys search
```

This project does not introduce a new AI model. Its contribution is connecting recognition, visual correction, provenance and export into a practical local workflow.

![Workbench with a generated aspirin example](docs/workbench.png)

## New in 1.0

- **Structure-to-search workflow:** hand off a confirmed structure to Reaxys with explicit sharing consent, exact/substructure options and MOL export as a fallback.
- **Local correction evidence:** retain source images, model drafts, corrected structures, reviewer attribution and model fingerprints, with an exportable review history.
- **Dataset quality checks:** compare chemical structures rather than raw SMILES strings, flag conflicting labels and prepare evidence for later dataset curation.
- **Offline preservation tools:** archive the installed DECIMER runtime and weights locally and verify restored recognition without Python network connections.

The workbench is free to use under [MITNC-1.0](LICENSE). Reaxys is a separate service requiring its own access. Correction records do not automatically train the model.

## Who it is for

**Researchers curating chemical literature and writing reviews.** Turn structures that exist only as images into editable, reusable SMILES. Reduce repetitive redrawing in ChemDraw or another editor, and prepare structures for classification, summary tables and review figures. Those downstream curation tasks remain under the researcher's control; this release handles one cropped structure at a time.

**Molecular AI and cheminformatics developers.** Recover machine-readable structures from literature images for dataset construction and property-prediction workflows. Reviewed SMILES can be parsed with tools such as RDKit into molecular graphs or prepared for GNN, Transformer and diffusion-model pipelines. These downstream models are not bundled with the workbench.

## Design principle

**AI reduces repetitive work; people retain scientific judgment.**

- Recognition output is a draft, not ground truth.
- "Reviewed" records a human check, not model confidence or a guarantee of chemical correctness.
- Changes to a structure or its review metadata require renewed confirmation.
- Source images, recognition drafts and correction records preserve provenance so decisions can be revisited.

In one sentence: **a local, free, human-reviewed bridge from chemical literature images to machine-readable molecular representations.**

## Why it exists

The workbench grew out of a practical research need: collecting molecular structures from the literature without repeatedly redrawing them or depending on a paid recognition service. The local workflow was used before being packaged for public release. This repository makes that working solution reusable, rather than presenting a new recognition model or a benchmark claim.

## Workflow

1. Upload, drag in, or paste a PNG, JPEG or WebP containing one structure.
2. Click **Recognize**. Compare the result against the source image.
3. Correct atoms, bonds, formal charges and stereochemistry in the editor.
4. Click **Confirm structure** when you have visually checked it.
5. Copy SMILES, export `.smi`, or export a `.structure.json` project to resume later.
6. Optionally choose **Search Reaxys**, check the search options and sharing notice, then **Continue to Reaxys**.

You can also load SMILES directly or draw a structure from scratch. An edit revokes the review flag. SMILES files are named `.draft.smi` or `.reviewed.smi`; a review flag is a user's assertion, not a model confidence score or chemical guarantee.

## Reaxys browser handoff

After confirmation, **Search Reaxys** prepares the reviewed structure for an exact or substructure search. Matching specified stereochemistry is enabled by default. **Continue to Reaxys** opens the official [Link-In](https://www.elsevier.support/reaxys/answer/how-do-i-use-the-linkin-feature) endpoint in a new tab. Complete institutional authentication there; the workbench never collects your credentials.

This is a browser handoff, not an embedded API integration. A Reaxys subscription or institutional access is required; the workbench remains free. Results stay in Reaxys and are not scraped, imported or included in the correction dataset. Authenticated result retrieval has not been verified in this release.

Only the reviewed SMILES, search options and a fixed application identifier are included in the outgoing link. Images, compound names, sources, notes and reviewer identities are not sent. The query may appear in browser history and Reaxys logs. Nothing is sent until you follow an external link.

For long queries or a failed redirect, use **Copy SMILES** or **Download MOL**, then import the structure in Reaxys using its [external-editor workflow](https://www.elsevier.support/reaxys/answer/can-i-use-an-external-structure-editor). Check the imported structure and search settings before submitting. Journal-specific structure formatting is not implemented.

![Reaxys handoff using the generated aspirin example](docs/reaxys-handoff.png)

## Local correction feedback

With **Save confirmed image / SMILES pair locally** checked, **Confirm structure** saves an evidence record to `.local-data/feedback.sqlite3`. Add a source reference and reviewer name. Use **Export corrections** to download a ZIP containing source images and `reviews.jsonl`.

Each confirmed example preserves the original image, recognition draft, corrected SMILES, editable structure, source, reviewer, timestamps and (for recognition performed on this server) DECIMER package version and a weight-content fingerprint. Exact repeat confirmations are deduplicated; changed labels create new events. Imported/manual predictions are explicitly marked unverified. Data stays local and is ignored by Git.

These records do **not** update model weights automatically. They form candidate training/evaluation evidence. Audit an exported ZIP with:

```bash
python -m pip install -r requirements-audit.txt
python scripts/audit_feedback.py smiles-corrections.zip --outdir correction-audit
```

The audit checks image hashes and compares canonical isomeric structures with RDKit, so alternate SMILES spellings are not counted as corrections. Conflicting targets for the same image are excluded pending adjudication. Its agreement rate describes the reviewed sample, not general model accuracy. Keep an independent holdout grouped by molecule/scaffold and source document before fine-tuning; evaluate a candidate model against the frozen original before replacing it. No training or automatic train/test split is implemented in this version.

## Offline preservation

`scripts/archive_runtime.py` copies an installed DECIMER model cache, snapshots installed source, downloads the exact runtime dependency packages, and saves official license metadata with SHA-256 hashes. Run it with `--runtime-python`, `--cache` (the existing `PYSTOW_HOME`) and `--output` pointing to a new directory. `--resume` continues a partial download.

Restore using a compatible Python interpreter and `pip install --no-index --find-links ARCHIVE/wheelhouse -r ARCHIVE/requirements-frozen.txt`. Set `PYSTOW_HOME=ARCHIVE/pystow`. Run `scripts/offline_check.py --archive ARCHIVE --image examples/aspirin.png` in that restored environment. It verifies archive hashes and blocks Python socket connections during recognition. Platform-specific wheels and the compatible Python interpreter are still required; this is not a universal OS image.

## Install and run

Prerequisites: **Node.js 24.14.1+**, **Python 3.10 or 3.11**, and an internet connection for dependency installation and the first model download. A GPU is not required. DECIMER/TensorFlow installation and performance depend on the platform; macOS is the locally exercised platform for this release.

```bash
git clone https://github.com/Vonkid/structure-smiles-workbench.git
cd structure-smiles-workbench
npm ci
npm run build
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-recognition.txt
python start.py
```

On Windows, use `py -3.11 -m venv .venv` and `.venv\Scripts\activate` instead of the two environment commands above.

Open **http://127.0.0.1:5181**. To use another port: `python start.py --port 5182`. Stop the server with Ctrl+C.

For editing without recognition, install `requirements.txt` instead. The editor works normally; image recognition requires the optional DECIMER dependencies.

## Data and privacy

- Recognition runs on your own computer. Uploaded image content is not sent to a hosted recognition API.
- DECIMER may download model weights from its upstream sources on first recognition. The model cache defaults to `.cache/`; it is excluded from Git.
- The current draft, including the image and editable structure, is saved in browser IndexedDB. It is specific to that browser and address/port. Clearing site data removes it. Export project files for durable backups and for sharing.
- Recognition uses a temporary PNG which is removed after the request. The local recognition log retains an image hash, prediction and model identity. Confirmed feedback additionally retains the source image and an append-only history of review snapshots. Browser project files contain the latest snapshot rather than the complete history.
- Reopened projects require fresh visual confirmation. No structure is automatically marked as accurate.

The server binds to loopback. This release is intended for local use, not a public multi-user deployment.

## Limits

Use cropped, single-structure images (up to 10 MB and 20 megapixels). Full-paper extraction, table matching, generic R-group resolution and guaranteed chemical correctness are outside this release. Poor images, coordination chemistry, charges, stereochemistry and abbreviations need particular care. A parseable SMILES can still describe the wrong molecule. Output preserves the editor's SMILES representation; this is not a cross-tool canonicalization service.

## Development

```bash
# Terminal 1 (Python environment active)
python -m uvicorn server.app:app --host 127.0.0.1 --port 8123
# Terminal 2
npm run dev
```

The development frontend uses port 5180. `RECOGNIZER_URL` can change its local backend target. Production uses one server via `start.py`.

```bash
npm test
python -m pip install -r requirements-audit.txt
python -m unittest discover -s tests
npx playwright install chromium
# With the built app running on port 5181:
npm run test:browser
```

## Credits and license

Vonkid licenses this revision of the workbench integration under MITNC-1.0. Earlier MIT grants remain in effect for the material they cover. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

- [DECIMER Image Transformer](https://github.com/Kohulan/DECIMER-Image_Transformer): image recognition, MIT.
- [Ketcher](https://github.com/epam/ketcher) and [Indigo](https://github.com/epam/Indigo): structure editing and chemical representations, Apache-2.0.
- React, Vite, FastAPI, Pillow, Uvicorn and Lucide provide application infrastructure under their respective licenses.

This project integrates existing recognition and editing engines; it does not introduce a new chemical image recognition model. Model weights are not redistributed in the repository or source release.

The upstream [standard model](https://zenodo.org/records/8300489) and [hand-drawn model](https://zenodo.org/records/10781330) records both declare **CC BY 4.0**. Their weights have separate terms from the workbench code; retain creator attribution and indicate modifications when redistributing modified weights. Source images in correction datasets retain their own rights and are not automatically covered by the workbench license.

For research using DECIMER, cite the upstream work, including Rajan et al., *DECIMER.ai: an open platform for automated optical chemical structure identification, segmentation and recognition in scientific publications*, Nature Communications 14, 5045 (2023), and the [upstream citation instructions](https://github.com/Kohulan/DECIMER-Image_Transformer#-citation).
