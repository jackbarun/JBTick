import math
import unittest
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx
import numpy as np
from pydantic import ValidationError

from backend.main import DemoProvider, Store, create_app
from backend.portfolio import Portfolio, Position, risk
from backend.pricing import Model, evaluate
from backend.research import (
    Benchmark,
    Hedge,
    QuoteStudy,
    experiment,
    hedge,
    quote_errors,
)


class PortfolioTest(unittest.TestCase):
    def setUp(self):
        self.call = Position(symbol="AAPL", kind="call", quantity=-2, entry=5, days=30)
        self.stock = Position(symbol="AAPL", kind="stock", quantity=150, entry=99)
        self.other = Position(symbol="SPY", kind="stock", quantity=-20, entry=201)
        self.legs = [self.call, self.stock, self.other]
        self.prices = {"AAPL": 100, "SPY": 200}
        self.model = Model("call", 100, 100, 30, 0.25, 0.0425, 0.005)

    def test_aggregation_and_units(self):
        d = risk(Portfolio(positions=self.legs, move=0, shift=0), self.prices)
        point = evaluate(self.model)
        g = point["greeks"]
        r = d["totals"]
        self.assertAlmostEqual(r["value"], 11000 - 200 * point["price"])
        self.assertAlmostEqual(r["gross"], 19000 + 200 * point["price"])
        self.assertAlmostEqual(r["pnl"], 170 - 200 * (point["price"] - 5))
        self.assertAlmostEqual(r["dollar_delta"], 11000 - 20000 * g["delta"])
        self.assertAlmostEqual(r["gamma_1pct"], -100 * g["gamma"])
        for k in ["theta", "vega", "rho"]:
            self.assertAlmostEqual(r[k], -200 * g[k])
        a = next(row for row in d["exposures"] if row["symbol"] == "AAPL")
        self.assertAlmostEqual(a["delta"], 150 - 200 * g["delta"])
        self.assertAlmostEqual(a["gamma"], -200 * g["gamma"])
        self.assertEqual(r["stress"], 0)
        self.assertEqual(d["matrix"][3][3], 0)

    def test_target_and_expiry(self):
        book = Portfolio(
            positions=self.legs, move=0.1, shift=0.1, elapsed=5, target="AAPL"
        )
        d = risk(book, self.prices)
        new_price = evaluate(replace(self.model, spot=110, days=25, volatility=0.35))[
            "price"
        ]
        self.assertAlmostEqual(
            d["totals"]["stress"],
            1500 - 200 * (new_price - evaluate(self.model)["price"]),
        )
        self.assertEqual(d["rows"][2]["stress"], 0)
        self.assertEqual(d["totals"]["stress"], d["matrix"][1][5])
        self.assertAlmostEqual(
            d["decay"][-1]["change"], 200 * evaluate(self.model)["price"]
        )
        final = risk(
            Portfolio(positions=self.legs, target="SPY", elapsed=30), self.prices
        )
        self.assertAlmostEqual(
            final["totals"]["stress"], 400 + final["decay"][-1]["change"]
        )
        self.assertEqual(final["limit"], 30)

    def test_invalid_and_missing(self):
        with self.assertRaises(ValidationError):
            Position(symbol="SPY", kind="put", quantity=0, entry=1)
        with self.assertRaises(ValidationError):
            Portfolio(positions=self.legs, target="IBM")
        for params in [{"elapsed": 31}, {"shift": -0.3}]:
            with self.assertRaises(ValueError):
                risk(Portfolio(positions=self.legs, **params), self.prices)
        with self.assertRaises(ValueError):
            risk(Portfolio(positions=self.legs), {})
        d = risk(
            Portfolio(positions=[self.call.model_copy(update={"volatility": 0.1})]),
            self.prices,
        )
        self.assertIsNone(d["matrix"][-1][0])
        self.assertIsNotNone(d["matrix"][-2][0])


class ExperimentsTest(unittest.TestCase):
    def test_seed_cost_and_common_paths(self):
        s = Hedge(paths=2000, sessions=31)
        a = hedge(s)
        self.assertEqual(a, hedge(s))
        self.assertNotEqual(a, hedge(Hedge(paths=2000, sessions=31, seed=9)))
        for r, free, double in zip(
            a["rows"],
            hedge(s.model_copy(update={"cost_bps": 0}))["rows"],
            hedge(s.model_copy(update={"cost_bps": 10}))["rows"],
        ):
            self.assertEqual(sum(r["counts"]), s.paths)
            self.assertEqual(r["gross"], free["net"])
            self.assertAlmostEqual(double["cost"], 2 * r["cost"])
            self.assertAlmostEqual(r["net"], r["gross"] - r["cost"])
            self.assertAlmostEqual(
                r["rmse"] ** 2, r["net"] ** 2 + r["sd"] ** 2 * (s.paths - 1) / s.paths
            )
        self.assertLess(a["rows"][0]["sd"], a["rows"][-1]["sd"])
        self.assertGreater(a["rows"][0]["cost"], a["rows"][-1]["cost"])

    def test_static_put_independent_cash_account(self):
        s = Hedge(side="put", strike=103, paths=500, sessions=15, realised=0.27)
        d = hedge(s)
        t = s.sessions / 252
        m = evaluate(Model("put", s.spot, s.strike, 365 * t, s.volatility, s.rate, 0))
        delta = m["greeks"]["delta"]
        self.assertAlmostEqual(d["initial_delta"], delta)
        z = (
            np.random.default_rng(s.seed)
            .standard_normal((s.sessions, s.paths))
            .sum(axis=0)
        )
        final = s.spot * np.exp(
            (s.rate - 0.5 * s.realised**2) * t + s.realised / math.sqrt(252) * z
        )
        carry = math.exp(s.rate * t)
        fees = abs(delta) * (s.spot * carry + final) * s.cost_bps / 10000
        net = (
            (m["price"] - delta * s.spot) * carry
            + delta * final
            - np.maximum(0, s.strike - final)
            - fees
        )
        row = d["rows"][-1]
        self.assertEqual(row["trades"], 2)
        self.assertAlmostEqual(row["net"], net.mean())
        self.assertAlmostEqual(row["cost"], fees.mean())
        self.assertAlmostEqual(row["p05"], np.quantile(net, 0.05))

    def test_quotes_and_exclusions(self):
        s = QuoteStudy(
            side="call",
            spot=100,
            days=365,
            volatility=0.2,
            rate=0.05,
            dividend=0,
            source="generated",
            origin="synthetic",
            quotes=[[110, 120], [100, 10]],
        )
        q = quote_errors(s)
        self.assertEqual(q["count"], 1)
        self.assertAlmostEqual(q["bias"], 0.45058357)
        self.assertEqual(q["bias"], q["mae"])
        self.assertEqual(q["bias"], q["rmse"])
        self.assertIsNone(q["rows"][1]["iv"])
        self.assertIsNone(
            quote_errors(s.model_copy(update={"quotes": [[100, 120]]}))["rmse"]
        )
        with self.assertRaises(ValueError):
            quote_errors(s.model_copy(update={"quotes": [[100, 5], [100, 6]]}))

    def test_model_experiment(self):
        s = Benchmark(
            side="put",
            spot=100,
            strike=100,
            days=365,
            volatility=0.2,
            rate=0.05,
            dividend=0,
            paths=2000,
            steps=100,
            seed=1,
        )
        d = experiment(s)
        self.assertEqual(d["benchmark"], d["sensitivity"][4]["price"])
        self.assertGreater(d["tree"][-1]["american"], d["benchmark"])
        self.assertEqual(d, experiment(s))


class ProjectsTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "projects.db"
        app = create_app(DemoProvider(), Store(self.path))
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://local"
        )
        self.addAsyncCleanup(self.client.aclose)

    async def test_revision_safety(self):
        post = self.client.post
        book = {
            "positions": [{"symbol": "AAPL", "kind": "put", "entry": 3, "quantity": 2}]
        }
        data = {"inputs": book, "name": "Portfolio"}
        a = (await post("/api/portfolios", json=data)).json()
        url = "/api/projects/portfolio/" + str(a["id"])
        data.update(id=a["id"], revision=1, name="Edited")
        b = (await post("/api/portfolios", json=data)).json()
        self.assertEqual(b["revision"], 2)
        self.assertEqual((await post("/api/portfolios", json=data)).status_code, 409)
        self.assertEqual((await self.client.get(url)).json(), b)
        self.assertEqual(
            (await self.client.delete(url + "?revision=1")).status_code, 409
        )
        self.assertEqual(
            (await self.client.delete(url + "?revision=2")).status_code, 200
        )
        self.assertEqual((await self.client.get(url)).status_code, 404)
        book["positions"][0]["symbol"] = "SPX"
        self.assertEqual((await post("/api/risk", json=book)).status_code, 422)

    async def test_replay_across_connections(self):
        url = "/api/research"
        body = {"inputs": {"mode": "hedge", "paths": 500}, "save_as": "Base"}
        a = (await self.client.post(url, json=body)).json()
        store = Store(self.path)
        self.assertEqual(store.projects("portfolio"), [])
        b = store.project("research", a["id"])
        self.assertEqual(a, b)
        replay = (
            await self.client.post(url, json={"inputs": b["payload"]["inputs"]})
        ).json()
        self.assertEqual(replay["payload"], a["payload"])
        self.assertEqual(len(store.projects("research")), 1)
        for bad in [
            {"mode": "hedge", "paths": 20001},
            {"mode": "hedge", "cost_bps": -1},
            {"mode": "missing"},
        ]:
            self.assertEqual(
                (await self.client.post(url, json={"inputs": bad})).status_code, 422
            )
