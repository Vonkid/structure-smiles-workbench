"""Content-based identity for cached DECIMER weights."""
import hashlib
from importlib.metadata import version
from pathlib import Path


def model_identity(cache):
    root = Path(cache) / "DECIMER-V2"
    files = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(block)
        files.append((path.relative_to(root).as_posix(), digest.hexdigest()))
    tree = hashlib.sha256("\n".join(f"{name} {sha}" for name, sha in files).encode()).hexdigest() if files else None
    return {"engine": "DECIMER", "package_version": version("DECIMER"), "weights_tree_sha256": tree, "inference_mode": "printed", "model_records": ["10.5281/zenodo.8300489", "10.5281/zenodo.10781330"]}
