"""Local, append-only recognition and human-review evidence."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import uuid
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def now():
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def database():
    root = Path(os.environ.get("SMILES_DATA_DIR", str(ROOT / ".local-data")))
    root.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(root / "feedback.sqlite3", timeout=30)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS recognition (
                id TEXT PRIMARY KEY, image_sha256 TEXT NOT NULL,
                original_smiles TEXT NOT NULL, model_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS images (
                sha256 TEXT PRIMARY KEY, extension TEXT NOT NULL, content BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS reviews (
                sequence INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT UNIQUE NOT NULL,
                content_sha256 TEXT NOT NULL, image_sha256 TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
        """)
        with conn:
            yield conn
    finally:
        conn.close()


def record_recognition(image_bytes, smiles, model):
    identifier = uuid.uuid4().hex
    image_hash = hashlib.sha256(image_bytes).hexdigest()
    with database() as conn:
        conn.execute("INSERT INTO recognition VALUES (?, ?, ?, ?, ?)", (identifier, image_hash, smiles, json.dumps(model), now()))
    return identifier, image_hash


def save_review(image_bytes, extension, fields):
    image_hash = hashlib.sha256(image_bytes).hexdigest()
    with database() as conn:
        prediction = None
        if fields.get("recognition_id"):
            prediction = conn.execute("SELECT * FROM recognition WHERE id=?", (fields["recognition_id"],)).fetchone()
            if prediction is None or prediction["image_sha256"] != image_hash:
                raise ValueError("Recognition does not match this source image. Recognize this image again before saving feedback.")
        payload = {
            "schema": "structure-smiles-feedback/1",
            "image_sha256": image_hash,
            "image_file": f"images/{image_hash}.{extension}",
            "corrected_smiles": fields["smiles"].strip(),
            "editable_structure": fields["ket"],
            "original_smiles": prediction["original_smiles"] if prediction else fields.get("original_smiles", ""),
            "recognition_id": prediction["id"] if prediction else None,
            "recognized_at": prediction["created_at"] if prediction else None,
            "model": json.loads(prediction["model_json"]) if prediction else None,
            "recognition_provenance": "server_recorded" if prediction else "manual_or_imported_unverified",
            "source": fields["source"], "name": fields["name"],
            "reviewer": fields["reviewer"], "review_notes": fields["notes"],
            "human_confirmed": True, "chemical_validation": "not_run",
            "training_status": "candidate_requires_audit",
        }
        # Identical retries are idempotent; changed labels remain separate events.
        signature = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
        previous = conn.execute("SELECT event_id,content_sha256 FROM reviews WHERE image_sha256=? ORDER BY sequence DESC LIMIT 1", (image_hash,)).fetchone()
        if previous and previous["content_sha256"] == signature:
            return {"event_id": previous["event_id"], "duplicate": True}
        payload.update(event_id=uuid.uuid4().hex, reviewed_at=now())
        conn.execute("INSERT OR IGNORE INTO images VALUES (?, ?, ?)", (image_hash, extension, image_bytes))
        conn.execute("INSERT INTO reviews(event_id,content_sha256,image_sha256,payload_json) VALUES (?,?,?,?)", (payload["event_id"], signature, image_hash, json.dumps(payload)))
        return {"event_id": payload["event_id"], "duplicate": False}


def summary():
    with database() as conn:
        row = conn.execute("SELECT COUNT(*) AS review_events, COUNT(DISTINCT image_sha256) AS images FROM reviews").fetchone()
        return dict(row)


def export_zip():
    content = io.BytesIO()
    with database() as conn, zipfile.ZipFile(content, "w", zipfile.ZIP_DEFLATED) as bundle:
        rows = [json.loads(row["payload_json"]) | {"sequence": row["sequence"]} for row in conn.execute("SELECT * FROM reviews ORDER BY sequence")]
        bundle.writestr("reviews.jsonl", "".join(json.dumps(row) + "\n" for row in rows))
        for image in conn.execute("SELECT * FROM images ORDER BY sha256"):
            bundle.writestr(f"images/{image['sha256']}.{image['extension']}", image["content"])
        bundle.writestr("README.txt", "Local human-reviewed image/SMILES evidence. All review events are retained. These are candidates, not automatically accepted training labels. Run scripts/audit_feedback.py, adjudicate conflicting labels, and split validation by source and molecular identity before model training. Images retain their original rights; export does not grant permission to redistribute them.\n")
    return content.getvalue()
