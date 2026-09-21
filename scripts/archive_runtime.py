"""Preserve an installed DECIMER runtime and its model cache for offline recovery."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import urllib.error
import urllib.request


def digest(path):
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def download(url):
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "Structure-SMILES-Workbench-Archive/1"})
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.read()
    except urllib.error.HTTPError as exc:
        if exc.code == 403 and shutil.which("curl"):
            return subprocess.check_output(["curl", "-fsSL", "--max-time", "60", url])
        raise


def finalize(root):
    files = [{"path": p.relative_to(root).as_posix(), "sha256": digest(p), "bytes": p.stat().st_size} for p in sorted(root.rglob("*")) if p.is_file() and p != root / "manifest.json"]
    info = json.loads((root / "runtime.json").read_text())
    (root / "manifest.json").write_text(json.dumps({"created_at": datetime.now(timezone.utc).isoformat(), "runtime": info, "files": files}, indent=2))
    print(json.dumps({"archive": str(root), "files": len(files), "bytes": sum(f['bytes'] for f in files)}))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--runtime-python", required=True)
    parser.add_argument("--cache", type=Path, required=True, help="PYSTOW_HOME containing DECIMER-V2")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--manifest-only", action="store_true")
    args = parser.parse_args()
    root = args.output.resolve()
    if args.manifest_only:
        finalize(root)
        return
    root.mkdir(parents=True, exist_ok=args.resume)
    models = root / "pystow" / "DECIMER-V2"
    if not models.exists():
        shutil.copytree(args.cache / "DECIMER-V2", models)
    freeze = subprocess.check_output([args.runtime_python, "-m", "pip", "freeze", "--all"], text=True)
    (root / "requirements-frozen.txt").write_text(freeze)
    info = subprocess.check_output([args.runtime_python, "-c", "import sys,platform,json; print(json.dumps({'python':sys.version,'platform':platform.platform(),'machine':platform.machine()}))"], text=True)
    (root / "runtime.json").write_text(info)
    licenses = root / "licenses"
    licenses.mkdir(exist_ok=args.resume)
    for record in (8300489, 10781330):
        data = json.loads(download(f"https://zenodo.org/api/records/{record}"))
        (licenses / f"zenodo-{record}.json").write_text(json.dumps(data, indent=2))
    for name, url in {
        "DECIMER-MIT.txt": "https://raw.githubusercontent.com/Kohulan/DECIMER-Image_Transformer/master/LICENSE",
        "CC-BY-4.0.txt": "https://creativecommons.org/licenses/by/4.0/legalcode.txt",
    }.items():
        if (licenses / name).exists():
            continue
        (licenses / name).write_bytes(download(url))
    # Preserve exact installed code, including local patches, independently of PyPI.
    installed = Path(subprocess.check_output([args.runtime_python, "-c", "import importlib.util; print(importlib.util.find_spec('DECIMER').submodule_search_locations[0])"], text=True).strip())
    if not (root / "installed-source" / "DECIMER").exists():
        shutil.copytree(installed, root / "installed-source" / "DECIMER", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    subprocess.run([args.runtime_python, "-m", "pip", "download", "--no-deps", "--dest", str(root / "wheelhouse"), "-r", str(root / "requirements-frozen.txt")], check=True)
    finalize(root)


if __name__ == "__main__":
    main()
