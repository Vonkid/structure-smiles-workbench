import io
import unittest
import tempfile
import os
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image
from server import app as service


class RecognitionTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        patcher = patch.dict(os.environ, {"SMILES_DATA_DIR": self.directory.name})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(service.app)
        buffer = io.BytesIO()
        Image.new("RGB", (50, 50), "white").save(buffer, "PNG")
        self.image = buffer.getvalue()

    def test_invalid_image_does_not_load_model(self):
        with patch.object(service, "_predict", None):
            response = self.client.post("/api/recognize", files={"file": ("a.png", b"not image", "image/png")})
        self.assertEqual(response.status_code, 422)

    def test_temporary_image_cleaned_and_result_marked_unreviewed(self):
        from pathlib import Path
        paths = []

        def predict(path):
            self.assertTrue(Path(path).exists())
            paths.append(path)
            return "CCO"

        with patch.object(service, "_predict", predict), patch.object(service, "_model_info", {"package_version": "test"}):
            response = self.client.post("/api/recognize", files={"file": ("a.png", self.image, "image/png")})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["review_required"])
        self.assertFalse(Path(paths[0]).exists())

    def test_parallel_recognition_is_rejected(self):
        service._lock.acquire()
        try:
            response = self.client.post("/api/recognize", files={"file": ("a.png", self.image, "image/png")})
            self.assertEqual(response.status_code, 409)
        finally:
            service._lock.release()

    def test_foreign_origin_cannot_post_images(self):
        response = self.client.post("/api/recognize", headers={"Origin": "https://example.com"})
        self.assertEqual(response.status_code, 403)


if __name__ == "__main__":
    unittest.main()
