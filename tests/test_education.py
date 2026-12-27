import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
from pydantic import ValidationError

from backend.lessons import examples
from backend.main import DemoProvider, Store, create_app
from backend.storage import Preferences


class EducationTest(unittest.TestCase):
    def test_examples(self):
        data = examples()
        self.assertEqual(len(data), 15)
        for row in data.values():
            self.assertEqual(len(row["xs"]), len(row["values"]))
            self.assertEqual(row["xs"], sorted(set(row["xs"])))
            self.assertIn(row["index"], range(len(row["xs"])))
        for k, x, y in [
            ("call", 105, 0),
            ("call", 115, 10),
            ("put", 85, 11),
            ("money", 103, 3),
            ("quotes", 40, 4.20),
            ("spread", 130, 7),
            ("spread", 80, -3),
            ("hedge", 100, 63.683065),
            ("theta", 90, 0),
            ("bsm", 100, 10.450584),
            ("mc", 50000, 10.457692),
            ("tree", 20, 10.35126),
        ]:
            self.assertAlmostEqual(
                data[k]["values"][data[k]["xs"].index(x)], y, places=5
            )

    def test_older_profile_and_progress(self):
        self.assertEqual(
            Preferences.model_validate_json('{"symbol":"SPY"}').completed, []
        )
        for bad in [["call", "call"], ["missing"]]:
            with self.assertRaises(ValidationError):
                Preferences(completed=bad)
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "profile.sqlite3"
            Store(path).write(Preferences(completed=["call", "gamma"]))
            self.assertEqual(Store(path).read().completed, ["call", "gamma"])


class ReportTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = Store(Path(folder.name) / "research.db")
        app = create_app(DemoProvider(), self.store)
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://local"
        )
        self.addAsyncCleanup(self.client.aclose)

    def check_pdf(self, response, pages=2):
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.content.startswith(b"%PDF-"))
        self.assertTrue(response.content.rstrip().endswith(b"%%EOF"))
        self.assertEqual(response.headers["content-type"], "application/pdf")
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertIn(f"/Count {pages} ".encode(), response.content)

    async def test_ephemeral_reports(self):
        base = {
            "side": "call",
            "spot": 100,
            "days": 30,
            "rate": 0,
            "dividend": 0,
            "volatility": 0.2,
        }
        hedge = {"mode": "hedge", "sessions": 5, "paths": 500}
        model = {
            "mode": "models",
            **base,
            "strike": 100,
            "paths": 1000,
            "steps": 2,
            "seed": 1,
        }
        quotes = {
            "mode": "quotes",
            **base,
            "source": "Illustrative quotes",
            "origin": "manual",
            "quotes": [[100, 101]],
        }
        for inputs in [hedge, model, model | {"volatility": 5, "days": 3650}, quotes]:
            self.check_pdf(await self.client.post("/api/reports", json=inputs))
        quotes["quotes"] = [[i, 2] for i in range(1, 81)]
        self.check_pdf(await self.client.post("/api/reports", json=quotes), 8)
        self.assertEqual(self.store.projects("research"), [])

    async def test_snapshot_report_uses_saved_result(self):
        a = await self.client.post(
            "/api/research",
            json={"inputs": {"mode": "hedge", "paths": 500}, "save_as": "Saved run"},
        )
        with patch(
            "backend.projects.experiment", side_effect=AssertionError("Recomputed")
        ):
            self.check_pdf(await self.client.get("/api/reports/" + str(a.json()["id"])))
        self.assertEqual((await self.client.get("/api/reports/999")).status_code, 404)
        self.assertEqual(
            (
                await self.client.post(
                    "/api/reports", json={"mode": "hedge", "seed": -1}
                )
            ).status_code,
            422,
        )
