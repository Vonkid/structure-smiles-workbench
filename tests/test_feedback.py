import base64
import hashlib
import io
import json
import os
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from fastapi.testclient import TestClient
from PIL import Image
from server import app as service, feedback


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        patcher = patch.dict(os.environ, {"SMILES_DATA_DIR": self.directory.name})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(service.app)
        content = io.BytesIO()
        Image.new("RGB", (30, 30), "white").save(content, "PNG")
        self.image = content.getvalue()
        self.prediction, _ = feedback.record_recognition(self.image, "CC", {"package_version": "test", "weights_tree_sha256": "test"})
        self.payload = {"image": "data:image/png;base64," + base64.b64encode(self.image).decode(), "smiles": "CCO", "ket": "{}", "human_confirmed": True, "recognition_id": self.prediction, "reviewer": "Test reviewer", "original_smiles": "CLIENT MUST NOT OVERRIDE"}

    def test_confirmation_required(self):
        result = self.client.post("/api/feedback", json=self.payload | {"human_confirmed": False})
        self.assertEqual(result.status_code, 422)
        self.assertEqual(feedback.summary()["images"], 0)

    def test_wrong_image_rejected(self):
        content = io.BytesIO()
        Image.new("RGB", (30, 30), "red").save(content, "PNG")
        altered = "data:image/png;base64," + base64.b64encode(content.getvalue()).decode()
        response = self.client.post("/api/feedback", json=self.payload | {"image": altered})
        self.assertEqual(response.status_code, 422)

    def test_export_retains_evidence_and_uses_server_prediction(self):
        response = self.client.post("/api/feedback", json=self.payload)
        self.assertEqual(response.status_code, 200)
        exported = self.client.get("/api/feedback/export")
        with zipfile.ZipFile(io.BytesIO(exported.content)) as bundle:
            row = json.loads(bundle.read("reviews.jsonl"))
            self.assertEqual(row["original_smiles"], "CC")
            self.assertEqual(row["corrected_smiles"], "CCO")
            self.assertEqual(row["reviewer"], "Test reviewer")
            self.assertEqual(row["image_sha256"], hashlib.sha256(bundle.read(row["image_file"])).hexdigest())
            self.assertEqual(row["training_status"], "candidate_requires_audit")

    def test_repeat_is_deduplicated_but_revisions_are_append_only(self):
        first = self.client.post("/api/feedback", json=self.payload).json()
        second = self.client.post("/api/feedback", json=self.payload).json()
        self.assertEqual(first["event_id"], second["event_id"])
        self.assertTrue(second["duplicate"])
        self.client.post("/api/feedback", json=self.payload | {"smiles": "CCN"})
        third = self.client.post("/api/feedback", json=self.payload).json()
        self.assertNotEqual(first["event_id"], third["event_id"])
        self.assertEqual(feedback.summary(), {"images": 1, "review_events": 3})

    def test_manual_import_is_not_claimed_as_measured_model_prediction(self):
        result = self.client.post("/api/feedback", json=self.payload | {"recognition_id": ""})
        self.assertEqual(result.status_code, 200)
        with zipfile.ZipFile(io.BytesIO(feedback.export_zip())) as bundle:
            row = json.loads(bundle.read("reviews.jsonl"))
            self.assertEqual(row["recognition_provenance"], "manual_or_imported_unverified")
            self.assertIsNone(row["model"])


if __name__ == "__main__":
    unittest.main()
