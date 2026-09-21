"""Recognize a public example with Python-level outbound networking blocked."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket


def deny(*args, **kwargs):
    raise RuntimeError("Network access disabled by offline check")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--image", type=Path, required=True)
    args = parser.parse_args()
    root = args.archive.resolve()
    manifest = json.loads((root / "manifest.json").read_text())
    for entry in manifest["files"]:
        path = root / entry["path"]
        value = hashlib.sha256()
        with path.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                value.update(block)
        if value.hexdigest() != entry["sha256"]:
            raise RuntimeError(f"Archive checksum mismatch: {entry['path']}")
    os.environ["PYSTOW_HOME"] = str(root / "pystow")
    os.environ["HF_HOME"] = str(root / "hfhome")
    socket.socket.connect = deny
    socket.socket.connect_ex = deny
    socket.create_connection = deny
    from DECIMER import predict_SMILES
    result = predict_SMILES(str(args.image.resolve()))
    print(json.dumps({"archive_hashes_verified": True, "python_network_blocked": True, "smiles": result}))
