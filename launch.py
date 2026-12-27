"""Local Windows entry point, also usable on other desktop systems."""

import os
import sys
import threading
import time
import webbrowser
from getpass import getpass

import uvicorn

from backend.main import ROOT, app


def open_when_ready(server: uvicorn.Server, url: str):
    for _ in range(200):
        if server.started:
            webbrowser.open(url)
            return
        time.sleep(0.1)


if __name__ == "__main__":
    if not (ROOT / "frontend/dist/index.html").is_file():
        raise SystemExit("JBTick frontend missing. Run the build first.")
    # The provider has read any inherited keys. Avoid passing them to the browser.
    os.environ.pop("APCA_API_KEY_ID", None)
    os.environ.pop("APCA_API_SECRET_KEY", None)
    if "--check" in sys.argv:
        from backend.diagnostics import check_install

        check_install()
        raise SystemExit(0)
    if "--paper-data" in sys.argv:
        print(
            "Optional Alpaca paper keys for this session only. Both entries are hidden."
        )
        feed = app.state.alpaca
        feed.key = feed.key or getpass("Paper API key ID > ").strip()
        feed.secret = feed.secret or getpass("Paper API secret > ").strip()
    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=8765, access_log=False)
    )
    url = "http://127.0.0.1:8765/"
    print(f"JBTick  |  {url}  |  Press Ctrl+C to stop.")
    threading.Thread(target=open_when_ready, args=(server, url), daemon=True).start()
    server.run()
