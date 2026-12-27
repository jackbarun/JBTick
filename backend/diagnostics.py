"""Offline portable-install check. Never access the user's profile or vendor APIs."""

import json
import socket
import threading
import time
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

from .main import DemoProvider, Store, create_app


def check_install():
    with TemporaryDirectory() as folder, socket.socket() as sock:
        app = create_app(DemoProvider(), Store(Path(folder) / "check.db"))
        sock.bind(("127.0.0.1", 0))
        host, port = sock.getsockname()
        server = uvicorn.Server(
            uvicorn.Config(
                app, host=host, port=port, log_level="warning", access_log=False
            )
        )
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(300):
                if server.started or not thread.is_alive():
                    break
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Local HTTP service could not start.")

            def read(route, payload=None):
                conn = HTTPConnection(host, port, timeout=20)
                try:
                    conn.request(
                        "POST" if payload else "GET",
                        route,
                        json.dumps(payload) if payload else None,
                        {"Content-Type": "application/json"},
                    )
                    response = conn.getresponse()
                    if response.status != 200:
                        raise RuntimeError(f"HTTP {response.status} on {route}")
                    content = response.read()
                    if response.getheader("Content-Type", "").startswith(
                        "application/json"
                    ):
                        return json.loads(content)
                    return content
                finally:
                    conn.close()

            if b'id="root"' not in read("/"):
                raise RuntimeError("Missing user interface.")
            print("Interface and local server OK")
            if (
                len(read("/api/workspace")["market"]["instruments"]) != 35
                or len(read("/api/lessons")) != 15
            ):
                raise RuntimeError("Market or lesson fixtures missing.")
            if not read("/api/volatility/AAPL?feed=demo")["slices"]:
                raise RuntimeError("Volatility calculation failed.")
            print("Demo data, volatility and course OK")
            spec = {"mode": "hedge", "seed": 42}
            saved = read(
                "/api/research", {"inputs": spec, "save_as": "Installation test"}
            )
            key = str(saved["id"])
            result = read("/api/projects/research/" + key)["payload"]["result"]
            if abs(result["rows"][0]["rmse"] - 0.47884839) > 1e-6:
                raise RuntimeError("Simulation differs from reference result.")
            if not read("/api/reports/" + key).startswith(b"%PDF-"):
                raise RuntimeError("Report could not be rendered.")
            print("SQLite, simulation and PDF OK")
        finally:
            server.should_exit = True
            thread.join(timeout=8)
            if thread.is_alive():
                raise RuntimeError("Server did not shut down.")
    print(f"JBTick {app.version} installation check passed.")
