# Structure SMILES Workbench

A local web workbench for turning chemical structure images into **human-reviewed SMILES**.

Paste a cropped structure image, recognize it with DECIMER, correct it in Ketcher while keeping the original in view, and export the result. No account or paid recognition API is required.

![Workbench with a generated aspirin example](docs/workbench.png)

## Workflow

1. Upload, drag in, or paste a PNG, JPEG or WebP containing one structure.
2. Click **Recognize**. Compare the result against the source image.
3. Correct atoms, bonds, formal charges and stereochemistry in the editor.
4. Click **Confirm structure** when you have visually checked it.
5. Copy SMILES, export `.smi`, or export a `.structure.json` project to resume later.

You can also load SMILES directly or draw a structure from scratch. An edit revokes the review flag. SMILES files are named `.draft.smi` or `.reviewed.smi`; a review flag is a user's assertion, not a model confidence score or chemical guarantee.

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
- Image files are converted to a temporary PNG for recognition and removed after the request. Exported projects contain the source image, initial recognition, latest corrected structure, notes, source reference and review timestamp. They do not contain a complete edit history.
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
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests
npx playwright install chromium
# With the built app running on port 5181:
npm run test:browser
```

## Credits and license

Workbench integration: MIT, copyright 2026 Vonkid. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

- [DECIMER Image Transformer](https://github.com/Kohulan/DECIMER-Image_Transformer): image recognition, MIT.
- [Ketcher](https://github.com/epam/ketcher) and [Indigo](https://github.com/epam/Indigo): structure editing and chemical representations, Apache-2.0.
- React, Vite, FastAPI, Pillow, Uvicorn and Lucide provide application infrastructure under their respective licenses.

This project integrates existing recognition and editing engines; it does not introduce a new chemical image recognition model. Model weights are not redistributed in the repository or source release.

For research using DECIMER, cite the upstream work, including Rajan et al., *DECIMER.ai: an open platform for automated optical chemical structure identification, segmentation and recognition in scientific publications*, Nature Communications 14, 5045 (2023), and the [upstream citation instructions](https://github.com/Kohulan/DECIMER-Image_Transformer#-citation).
