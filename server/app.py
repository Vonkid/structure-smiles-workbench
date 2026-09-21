"""Loopback-only recognition service and built frontend host."""
import io
import logging
import os
from pathlib import Path
import tempfile
import threading
import warnings
import base64
import binascii
import json
import re

from fastapi import FastAPI, HTTPException, UploadFile, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from server import feedback
from server.model_info import model_identity

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault("PYSTOW_HOME", str(ROOT / ".cache" / "pystow"))
os.environ.setdefault("HF_HOME", str(ROOT / ".cache" / "huggingface"))
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 20_000_000
app = FastAPI(title="Structure SMILES Workbench", version="1.0.0")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "[::1]", "testserver"])
_predict = None
_lock = threading.Lock()
_status = "unloaded"
_model_info = None
log = logging.getLogger(__name__)


@app.middleware("http")
async def same_origin(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and origin:
        from urllib.parse import urlparse
        if urlparse(origin).hostname not in {"127.0.0.1", "localhost", "::1"}:
            return JSONResponse({"detail": "Only local browser requests are accepted."}, status_code=403)
    return await call_next(request)


@app.get("/api/health")
def health():
    return {"status": _status, "engine": "DECIMER"}


def image_as_png(data: bytes) -> bytes:
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image exceeds 10 MB.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as img:
                if img.format not in {"PNG", "JPEG", "WEBP"}:
                    raise HTTPException(415, "Use PNG, JPEG or WebP.")
                if img.width * img.height > MAX_PIXELS:
                    raise HTTPException(413, "Image exceeds 20 megapixels.")
                img.load()
                rgba = img.convert("RGBA")
                background = Image.new("RGBA", rgba.size, "white")
                background.alpha_composite(rgba)
                out = io.BytesIO()
                background.convert("RGB").save(out, format="PNG")
                return out.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise HTTPException(422, "Image is invalid or too large.") from exc


@app.post("/api/recognize")
def recognize(file: UploadFile):
    global _predict, _status, _model_info
    if not _lock.acquire(blocking=False):
        raise HTTPException(409, "Another recognition is running. Please wait.")
    path = None
    try:
        data = file.file.read(MAX_BYTES + 1)
        png = image_as_png(data)
        if _predict is None:
            _status = "loading"
            try:
                from DECIMER import predict_SMILES
                _predict = predict_SMILES
            except Exception as exc:
                _status = "error"
                log.exception("DECIMER could not load")
                raise HTTPException(503, "DECIMER could not load. Install requirements-recognition.txt and check the server log. First use requires a model download.") from exc
        _status = "ready"
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as temp:
            temp.write(png)
            path = temp.name
        result = _predict(path)
        if not isinstance(result, str) or not result.strip():
            raise HTTPException(422, "No SMILES recognized. Try a clearer crop containing one structure.")
        if _model_info is None:
            _model_info = model_identity(os.environ["PYSTOW_HOME"])
        recognition_id, image_hash = feedback.record_recognition(data, result.strip(), _model_info)
        return {"smiles": result.strip(), "engine": "DECIMER " + _model_info["package_version"], "review_required": True, "recognition_id": recognition_id, "image_sha256": image_hash, "model": _model_info}
    except HTTPException:
        raise
    except Exception as exc:
        log.exception("Recognition failed")
        raise HTTPException(500, "Recognition failed. Check the image and server log.") from exc
    finally:
        if path:
            Path(path).unlink(missing_ok=True)
        file.file.close()
        _lock.release()


class FeedbackInput(BaseModel):
    image: str = Field(max_length=15 * 1024 * 1024)
    smiles: str = Field(min_length=1, max_length=100000)
    ket: str = Field(max_length=5 * 1024 * 1024)
    original_smiles: str = Field(default="", max_length=100000)
    recognition_id: str = Field(default="", max_length=64)
    name: str = Field(default="", max_length=1000)
    source: str = Field(default="", max_length=10000)
    reviewer: str = Field(default="", max_length=1000)
    notes: str = Field(default="", max_length=20000)
    human_confirmed: bool = False


@app.post("/api/feedback")
def save_feedback(payload: FeedbackInput):
    if not payload.human_confirmed or not payload.smiles.strip():
        raise HTTPException(422, "A non-empty structure and human confirmation are required.")
    match = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)", payload.image)
    if not match:
        raise HTTPException(422, "A source image is required.")
    try:
        data = base64.b64decode(match.group(2), validate=True)
        image_as_png(data)
        if not isinstance(json.loads(payload.ket), dict):
            raise ValueError("Invalid editable structure.")
        return feedback.save_review(data, match.group(1), payload.model_dump())
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/feedback/summary")
def feedback_summary():
    return feedback.summary()


@app.get("/api/feedback/export")
def feedback_export():
    return Response(feedback.export_zip(), media_type="application/zip", headers={"Content-Disposition": 'attachment; filename="smiles-corrections.zip"'})


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="frontend")
