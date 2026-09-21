import io
import json
import hashlib
from pathlib import Path
import tempfile
import unittest
import zipfile

try:
    from scripts.audit_feedback import audit
except ImportError:
    audit = None


@unittest.skipIf(audit is None, "Install requirements-audit.txt for chemistry audit tests")
class AuditTests(unittest.TestCase):
    def test_equivalent_smiles_are_not_counted_as_chemical_corrections(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "feedback.zip"
            sha = hashlib.sha256(b"test image").hexdigest()
            record = {"sequence": 1, "image_file": "images/a.png", "image_sha256": sha, "corrected_smiles": "OCC", "original_smiles": "CCO", "recognition_provenance": "server_recorded"}
            with zipfile.ZipFile(path, "w") as bundle:
                bundle.writestr("images/a.png", b"test image")
                bundle.writestr("reviews.jsonl", json.dumps(record))
            report, _ = audit(path)
            self.assertEqual(report["chemically_equal_predictions"], 1)

    def test_conflicting_labels_excluded_from_candidates(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "feedback.zip"
            sha = hashlib.sha256(b"test image").hexdigest()
            record = {"sequence": 1, "image_file": "images/a.png", "image_sha256": sha, "corrected_smiles": "CCO", "original_smiles": "CC", "recognition_provenance": "server_recorded"}
            with zipfile.ZipFile(path, "w") as bundle:
                bundle.writestr("images/a.png", b"test image")
                bundle.writestr("reviews.jsonl", json.dumps(record) + "\n" + json.dumps(record | {"sequence": 2, "corrected_smiles": "CCN"}))
            report, candidates = audit(path)
            self.assertEqual(report["conflicting_label_images"], [sha])
            self.assertEqual(candidates, [])
