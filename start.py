"""Start the built application on localhost."""
import argparse
from pathlib import Path
import webbrowser
import threading

import uvicorn

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=5181)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if not (Path(__file__).resolve().parent / "dist" / "index.html").exists():
        parser.error("Frontend is not built. Run npm ci followed by npm run build.")
    if not args.no_browser:
        threading.Timer(1.5, lambda: webbrowser.open(f"http://127.0.0.1:{args.port}")).start()
    uvicorn.run("server.app:app", host="127.0.0.1", port=args.port)
