import itertools
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx

from backend.demo import DemoProvider, combine
from backend.main import create_app
from backend.storage import Store


class DemoTest(unittest.TestCase):
    def test_consistent_quotes_and_bars(self):
        provider = DemoProvider()
        market = provider.snapshot()
        self.assertEqual(market.quality, "synthetic")
        self.assertEqual(len(market.instruments), 35)
        for q in market.instruments:
            with self.subTest(symbol=q.symbol):
                self.assertEqual(q.spark[-1], q.latest.close)
                self.assertEqual(q.latest.time, market.as_of.timestamp())
                self.assertEqual(q.latest.volume is None, q.kind == "Index")
                daily = provider.history(q.symbol, "1Y")
                self.assertEqual(q.previous, daily[-2].close)
                self.assertEqual(q.latest, combine(provider.history(q.symbol, "1D")))
                self.assertEqual(
                    q.latest, combine(provider.history(q.symbol, "1M")[-13:])
                )
                for period in ("1D", "1W", "1M", "3M", "6M", "YTD", "1Y"):
                    bars = provider.history(q.symbol, period)
                    self.assertEqual(bars[-1].close, q.latest.close)
                    self.assertTrue(
                        all(a.time < b.time for a, b in itertools.pairwise(bars))
                    )
                    for b in bars:
                        self.assertTrue(
                            0
                            < b.low
                            <= min(b.open, b.close)
                            <= max(b.open, b.close)
                            <= b.high
                        )
                        self.assertTrue(b.volume is None or b.volume >= 0)


class ApiTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.path = Path(root.name) / "data/profile.sqlite3"
        app = create_app(DemoProvider(), Store(self.path))
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        )
        self.addAsyncCleanup(self.client.aclose)

    async def test_validation_and_persistence(self):
        data = (await self.client.get("/api/workspace")).json()
        self.assertEqual(data["market"]["quality"], "synthetic")
        prefs = data["preferences"] | {
            "watchlist": [],
            "symbol": "QQQ",
            "period": "1D",
            "initials": "ab",
        }
        response = await self.client.put("/api/preferences", json=prefs)
        self.assertEqual(response.status_code, 200)
        saved = Store(self.path).read()
        self.assertEqual(saved.initials, "AB")
        self.assertEqual(saved.watchlist, [])
        self.assertEqual(saved.symbol, "QQQ")
        for invalid in [
            {"symbol": "XYZ"},
            {"watchlist": ["SPY", "SPY"]},
            {"period": "5Y"},
            {"initials": "123"},
            {"extra": True},
            {"volume": "yes"},
        ]:
            result = await self.client.put("/api/preferences", json=prefs | invalid)
            self.assertEqual(result.status_code, 422)
            self.assertEqual(Store(self.path).read(), saved)

    async def test_history(self):
        result = await self.client.get("/api/history/AAPL?period=1D")
        self.assertEqual(len(result.json()), 78)
        self.assertEqual(
            (await self.client.get("/api/history/FAKE?period=1M")).status_code, 404
        )
        self.assertEqual(
            (await self.client.get("/api/history/SPY?period=all")).status_code, 422
        )
