import unittest
from dataclasses import replace
from math import exp, log, sqrt
from statistics import stdev

from pydantic import ValidationError

from backend.chain import synthetic
from backend.demo import CLOSE, DemoProvider
from backend.models import Comparison, compare, scenarios, simulate, tree
from backend.pricing import Inputs, Model, evaluate
from backend.strategy import Leg, Strategy, strategy
from backend.volatility import realised, surface

call = Model("call", 100, 100, 365, 0.2, 0.05, 0)
put = replace(call, side="put")


class ModelTest(unittest.TestCase):
    def test_tree_convergence_and_exercise(self):
        for m in (call, put, replace(put, dividend=0.01, rate=-0.01)):
            benchmark = evaluate(m)["price"]
            eu, am = tree(m, 800)
            self.assertLess(abs(eu - benchmark), 0.004)
            self.assertLess(abs(eu - benchmark), abs(tree(m, 10)[0] - benchmark))
            self.assertGreaterEqual(am, eu)
            self.assertGreaterEqual(am, m.intrinsic)
        self.assertAlmostEqual(tree(call, 300)[0], tree(call, 300)[1], 10)
        self.assertAlmostEqual(tree(put, 800)[1], 6.09, places=2)
        self.assertAlmostEqual(tree(replace(put, spot=45), 500)[1], 55, places=7)
        self.assertGreater(
            tree(replace(call, dividend=0.1), 300)[1],
            tree(replace(call, dividend=0.1), 300)[0],
        )
        self.assertRaises(ValueError, tree, replace(call, volatility=0.0001), 30)

    def test_simulation_convergence_seed_and_interval(self):
        for m in (call, put):
            series, issue = simulate(m, 100000, 42)
            self.assertIsNone(issue)
            self.assertEqual(series, simulate(m, 100000, 42)[0])
            self.assertNotEqual(series, simulate(m, 100000, 43)[0])
            self.assertLess(series[-1]["se"], series[0]["se"] * 0.4)
            self.assertAlmostEqual(
                series[-1]["high"] - series[-1]["price"], 1.96 * series[-1]["se"]
            )
            self.assertLess(
                abs(series[-1]["price"] - evaluate(m)["price"]), 4 * series[-1]["se"]
            )
        self.assertIsNone(simulate(replace(call, strike=1e5), 10000, 5)[0][-1]["se"])
        self.assertTrue(simulate(replace(call, volatility=4), 10000, 5)[1])

    def test_limits(self):
        for m in (replace(call, days=0, spot=110), replace(put, volatility=0, spot=90)):
            benchmark = evaluate(m)["price"]
            self.assertAlmostEqual(tree(m, 250)[0], benchmark)
            sample = simulate(m, 1000, 0)[0][-1]
            self.assertAlmostEqual(sample["price"], benchmark)
            self.assertEqual(sample["se"], 0)
        for bad in [{"steps": 0}, {"paths": 1}, {"seed": -1}, {"paths": 1000001}]:
            with self.assertRaises(ValidationError):
                Comparison(
                    **(vars(call) | {"steps": 300, "paths": 10000, "seed": 1} | bad)
                )
        result = compare(
            Comparison(
                **vars(replace(call, volatility=0.00001)), steps=5, paths=1000, seed=1
            )
        )
        self.assertTrue(result["tree_issue"])

    def test_heatmap_base_and_edges(self):
        for m in (
            call,
            replace(put, days=0, volatility=0, rate=-0.2),
            replace(call, rate=1, days=3650),
        ):
            for key in ("rate", "volatility", "days"):
                grid = scenarios(Inputs(**vars(m)), key)
                self.assertEqual(len(grid["levels"]), 9)
                row = grid["levels"].index(getattr(m, key))
                self.assertEqual(grid["grid"][row][4], evaluate(m))


def leg(kind, qty, strike, entry=None):
    return Leg(kind=kind, quantity=qty, strike=strike, entry=entry)


def setup(*legs, **kwargs):
    return Strategy(
        **(
            {
                "legs": list(legs),
                "days": 365,
                "elapsed": 0,
                "spot": 100,
                "volatility": 0.2,
                "shift": 0,
                "rate": 0.05,
                "dividend": 0,
            }
            | kwargs
        )
    )


class StrategyTest(unittest.TestCase):
    def test_spread_extrema_and_unlimited_tails(self):
        long = leg("call", 1, 100, 7)
        short = leg("call", -1, 110, 3)
        result = strategy(setup(long, short))
        self.assertEqual(
            (result["max_loss"], result["max_profit"], result["roots"]),
            (400, 600, [104]),
        )
        self.assertIsNone(strategy(setup(long))["max_profit"])
        self.assertIsNone(strategy(setup(short))["max_loss"])
        self.assertEqual(strategy(setup(leg("put", -1, 100, 5)))["max_loss"], 9500)
        self.assertEqual(
            strategy(setup(long, leg("call", -1, 100, 7)))["flat"],
            [(0.0, 100.0), (100.0, None)],
        )

    def test_equity_hedges_and_greeks(self):
        stock = leg("stock", 100, 100, 100)
        covered = strategy(setup(stock, leg("call", -1, 100, 7)))
        self.assertEqual(covered["roots"], [93])
        self.assertEqual(covered["max_profit"], 700)
        self.assertEqual(covered["max_loss"], 9300)
        self.assertEqual(covered["stock_cost"], 10000)
        self.assertEqual(covered["premium"], -700)
        for key, g in evaluate(call)["greeks"].items():
            self.assertAlmostEqual(
                covered["greeks"][key], (100 if key == "delta" else 0) - 100 * g
            )
        protective = strategy(setup(stock, leg("put", 1, 90, 2)))
        self.assertEqual(protective["max_loss"], 1200)
        self.assertIsNone(protective["max_profit"])

    def test_condor_and_scenario(self):
        legs = [
            leg("put", 1, 80, 1),
            leg("put", -1, 90, 3),
            leg("call", -1, 110, 3),
            leg("call", 1, 120, 1),
        ]
        result = strategy(setup(*legs, elapsed=365, shift=0.2))
        self.assertEqual(result["roots"], [86, 114])
        self.assertEqual(result["max_loss"], 600)
        self.assertEqual(result["max_profit"], 400)
        self.assertTrue(all(r["expiry"] == r["scenario"] for r in result["curve"]))
        dynamic = strategy(setup(leg("call", 1, 100), leg("put", 1, 100)))
        self.assertEqual(len(dynamic["roots"]), 2)
        self.assertAlmostEqual(
            next(r for r in dynamic["curve"] if r["spot"] == 100)["scenario"], 0
        )
        with self.assertRaises(ValidationError):
            setup(*legs, shift=-0.4)
        with self.assertRaises(ValidationError):
            setup(*legs, elapsed=500)
        with self.assertRaises(ValidationError):
            setup(leg("call", 0, 100))


class SurfaceTest(unittest.TestCase):
    def test_chain_recovery_and_rejections(self):
        book = synthetic("AAPL", 214.63, CLOSE)
        data = surface(book)
        self.assertEqual(len(data["slices"]), 6)
        self.assertTrue(data["rejected"])
        self.assertIsNone(data["realised"]["20"])
        for row in data["slices"]:
            nearest = row["nearest"]
            self.assertEqual(nearest["strike"], 215)
            skew = 215 / 214.63 - 1
            estimate = (
                0.239 + 0.055 * exp(-row["days"] / 36) - 0.21 * skew + 1.6 * skew**2
            )
            self.assertAlmostEqual(nearest["iv"], estimate, 3)
            for point in row["points"]:
                self.assertEqual(point["iv"] is None, point["issue"] is not None)
                self.assertEqual(
                    point["side"], "call" if point["strike"] >= book.spot else "put"
                )

    def test_missing_preferred_quote(self):
        book = synthetic("AAPL", 214.63, CLOSE)
        book.contracts = [
            c for c in book.contracts if not (c.strike == 215 and c.side == "call")
        ]
        data = surface(book)
        self.assertEqual(data["rejected"]["Missing preferred side."], 6)
        self.assertTrue(all(r["nearest"]["strike"] != 215 for r in data["slices"]))

    def test_realised_log_sample_window(self):
        bars = DemoProvider().history("AAPL", "1Y")
        self.assertIsNone(realised(bars[:20], 20))
        logs = [log(b.close) for b in bars[-21:]]
        self.assertAlmostEqual(
            realised(bars, 20),
            stdev(logs[i + 1] - logs[i] for i in range(20)) * sqrt(252),
        )
