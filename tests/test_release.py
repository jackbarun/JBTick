"""Independent numerical checks and cross-module regression tests for release."""

import unittest
from datetime import datetime
from math import exp, log, pi, sqrt
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
import numpy as np

from backend.alpaca import NY, Alpaca, FeedError, price
from backend.chain import report, synthetic
from backend.main import DemoProvider, Store, create_app
from backend.portfolio import Portfolio, Position, risk
from backend.pricing import Model, evaluate
from backend.research import Hedge, hedge
from backend.volatility import surface


class ReleaseChecks(unittest.TestCase):
    def test_discounted_payoff_integral(self):
        # Integrate the terminal payoff directly under the normal density.
        # Splitting at the strike avoids putting a kink inside a quadrature interval.
        nodes, weights = np.polynomial.legendre.leggauss(64)
        for spot, k, days, vol, r, q in [
            (100, 100, 365, 0.2, 0.05, 0),
            (83, 90, 30, 0.43, -0.02, 0.01),
            (182, 125, 720, 0.57, 0.07, 0.09),
        ]:
            t = days / 365
            drift = (r - q - vol**2 / 2) * t
            width = vol * sqrt(t)
            split = (log(k / spot) - drift) / width
            for side, lo, hi, sign in [("call", split, 10, 1), ("put", -10, split, -1)]:
                z = (lo + hi) / 2 + nodes * (hi - lo) / 2
                terminal = spot * np.exp(drift + width * z)
                integrand = sign * (terminal - k) * np.exp(-z * z / 2) / sqrt(2 * pi)
                value = exp(-r * t) * (hi - lo) / 2 * (weights @ integrand)
                m = Model(side, spot, k, days, vol, r, q)
                self.assertAlmostEqual(evaluate(m)["price"], value, delta=1e-9)

    def test_all_demo_contracts_and_surfaces(self):
        market = DemoProvider().snapshot()
        n = accepted = 0
        for item in market.instruments:
            if item.kind == "Index":
                continue
            book = synthetic(item.symbol, item.latest.close, market.as_of)
            grid = surface(book)
            self.assertEqual(len(grid["slices"]), 6)
            issues = 0
            for line in grid["slices"]:
                chain = report(book, line["expiry"])
                self.assertEqual(len(chain["rows"]), 29)
                for point, row in zip(line["points"], chain["rows"], strict=True):
                    self.assertEqual(point["strike"], row["strike"])
                    self.assertEqual(point["iv"], row[point["side"]]["iv"])
                    issues += bool(point["issue"])
                    for side in ["call", "put"]:
                        n += 1
                        c = row[side]
                        if c["issue"]:
                            self.assertIsNone(c["iv"])
                            self.assertIsNone(c["greeks"])
                            continue
                        accepted += 1
                        m = Model(
                            side,
                            book.spot,
                            c["strike"],
                            chain["days"],
                            c["iv"],
                            chain["rate"],
                            chain["dividend"],
                        )
                        self.assertAlmostEqual(
                            evaluate(m)["price"], c["mid"], delta=1e-7
                        )
            self.assertEqual(issues, sum(grid["rejected"].values()))
        self.assertEqual(n, 10440)
        self.assertTrue(n * 0.5 < accepted < n)
        print(f"Demo contracts: {accepted} repriced, {n - accepted} excluded.")

    def test_full_portfolio_at_expiry(self):
        # 25 short call spreads with offsetting stock positions across two names.
        legs = [
            Position(kind="call", symbol="ABC", strike=95, quantity=-1, entry=9),
            Position(kind="call", symbol="ABC", strike=110, quantity=1, entry=3),
            Position(kind="stock", symbol="ABC", quantity=10, entry=100),
            Position(kind="stock", symbol="XYZ", quantity=-20, entry=50),
        ]
        for move in [-0.95, -0.05, 0, 0.1, 2]:
            totals = risk(
                Portfolio(positions=legs * 25, elapsed=30, move=move),
                {"ABC": 100, "XYZ": 50},
            )["totals"]
            spot = 100 * (1 + move)
            expected = 25 * 100 * (6 - max(0, spot - 95) + max(0, spot - 110))
            self.assertAlmostEqual(
                totals["pnl"] + totals["stress"], expected, delta=1e-8
            )

    def test_sparse_tail_diagnostic(self):
        for side, exercised in [("call", 0), ("put", 500)]:
            result = hedge(Hedge(paths=500, side=side, strike=1000))
            self.assertEqual(result["exercised"], exercised)
            self.assertTrue(result["warning"])
        self.assertIsNone(hedge(Hedge(paths=500))["warning"])

    def test_provider_rejects_bad_pages(self):
        self.assertIsNone(price(10**800))
        trade = {"trade": {"p": 100, "t": datetime.now(NY).isoformat()}}
        repeat = {"snapshots": {}, "next_page_token": "again"}
        with httpx.Client() as client:
            feed = Alpaca(client)
            for pages, reason in [
                ([trade, {"snapshots": {}}], "No supported"),
                ([trade, repeat, repeat], "continuation token"),
            ]:
                with (
                    patch.object(feed, "_get", side_effect=pages),
                    self.assertRaisesRegex(FeedError, reason),
                ):
                    feed.snapshot("AAPL")
                self.assertFalse(feed.cache)


class APIRegression(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = create_app(DemoProvider(), Store(Path(temp.name) / "test.db"))
        self.addCleanup(self.app.state.alpaca.client.close)
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.app), base_url="http://test"
        )
        self.addAsyncCleanup(self.client.aclose)

    async def test_nonfinite_fields(self):
        for bad in ["NaN", "1e500", "-Infinity"]:
            res = await self.client.post(
                "/api/pricing",
                content='{"spot":' + bad + "}",
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(res.status_code, 422)
            self.assertTrue(any(e["loc"][-1] == "spot" for e in res.json()["detail"]))
            self.assertNotIn(bad, res.text)

    async def test_cache_separates_expiry_and_provider(self):
        url = "/api/chain/AAPL?feed="
        a = await self.client.get(url + "demo")
        b = await self.client.get(url + "demo&expiry=2025-06-06")
        self.assertNotEqual(a.json()["expiry"], b.json()["expiry"])
        self.assertEqual((await self.client.get(url + "demo")).content, a.content)
        with patch.object(
            self.app.state.alpaca, "snapshot", side_effect=FeedError("test", 429)
        ):
            for route in ["chain", "volatility"]:
                path = f"/api/{route}/AAPL?feed="
                self.assertEqual(
                    (await self.client.get(path + "demo")).status_code, 200
                )
                self.assertEqual(
                    (await self.client.get(path + "alpaca")).status_code, 429
                )
