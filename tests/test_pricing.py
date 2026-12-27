import math
import unittest
from dataclasses import replace

from pydantic import ValidationError

from backend.pricing import Inputs, Model, evaluate, implied, laboratory

BASE = Model("call", 100, 100, 365, 0.2, 0.05, 0)


def value(m):
    return evaluate(m)["price"]


class PricingTest(unittest.TestCase):
    def test_known_values(self):
        result = evaluate(BASE)
        self.assertAlmostEqual(result["price"], 10.450583572185565, 10)
        self.assertAlmostEqual(value(replace(BASE, side="put")), 5.573526022256971, 10)
        expected = {
            "delta": 0.6368306512,
            "gamma": 0.0187620173,
            "theta": -0.0175726782,
            "vega": 0.3752403469,
            "rho": 0.5323248155,
        }
        for k, v in expected.items():
            self.assertAlmostEqual(result["greeks"][k], v, 8)

    def test_parity_bounds_and_monotonicity(self):
        for rate in [-0.04, 0, 0.08]:
            for days in [1, 30, 365, 1500]:
                for vol in [0, 0.05, 0.45, 2]:
                    for spot in [1, 80, 100, 120, 1e6]:
                        call = Model("call", spot, 100, days, vol, rate, 0.025)
                        put = replace(call, side="put")
                        parity = spot * math.exp(-0.025 * days / 365) - 100 * math.exp(
                            -rate * days / 365
                        )
                        self.assertAlmostEqual(
                            value(call) - value(put), parity, places=7
                        )
                        for m in (call, put):
                            price = value(m)
                            lo, hi = m.bounds()
                            self.assertTrue(lo - 1e-8 <= price <= hi + 1e-8)
                            self.assertGreaterEqual(
                                m.sign * (value(replace(m, spot=spot + 1)) - price),
                                -1e-8,
                            )
                            self.assertLessEqual(
                                m.sign * (value(replace(m, strike=101)) - price), 1e-8
                            )
                            self.assertGreaterEqual(
                                value(replace(m, volatility=vol + 0.1)), price - 1e-8
                            )

    def test_expiration_and_deterministic_limit(self):
        for side in ("put", "call"):
            for spot in (50, 100, 140):
                m = replace(BASE, side=side, days=0, spot=spot)
                self.assertEqual(
                    evaluate(m),
                    {"price": max(0, m.sign * (spot - 100)), "greeks": None},
                )
                self.assertIsNone(implied(m, 1)[0])
                m = replace(m, days=365, volatility=0)
                self.assertAlmostEqual(
                    value(m), max(0, m.sign * (spot - 100 * math.exp(-0.05)))
                )
                self.assertIsNone(evaluate(m)["greeks"])

    def test_numerical_greeks(self):
        for side in ("put", "call"):
            for m in [
                replace(BASE, side=side),
                Model(side, 104, 96, 40, 0.38, -0.01, 0.04),
                Model(side, 80, 105, 270, 0.41, 0.06, 0.025),
            ]:
                g = evaluate(m)["greeks"]

                def shift(field, h, m=m):
                    return value(replace(m, **{field: getattr(m, field) + h}))

                for name, field, h, scale in [
                    ("delta", "spot", 0.001, 1),
                    ("theta", "days", 0.001, -1),
                    ("vega", "volatility", 1e-5, 0.01),
                    ("rho", "rate", 1e-5, 0.01),
                ]:
                    self.assertAlmostEqual(
                        g[name],
                        scale * (shift(field, h) - shift(field, -h)) / (2 * h),
                        7,
                    )
                self.assertAlmostEqual(
                    g["gamma"],
                    (shift("spot", 0.01) - 2 * value(m) + shift("spot", -0.01))
                    / 0.0001,
                    7,
                )

    def test_iv(self):
        for side in ("call", "put"):
            for vol in [0.02, 0.2, 0.9, 2.5, 5]:
                for spot in [98, 100, 105]:
                    m = Model(side, spot, 100, 120, vol, 0.02, 0.01)
                    recovered, err = implied(m, value(m))
                    self.assertIsNone(err)
                    self.assertAlmostEqual(recovered, vol, 8)
        for invalid in [0, 1, 100, 101, *BASE.bounds()]:
            self.assertIsNone(implied(BASE, invalid)[0])
        self.assertIsNone(implied(replace(BASE, days=1), 50)[0])

    def test_input_domain_and_curve(self):
        for k, v in [
            ("spot", 0),
            ("strike", -10),
            ("days", -1),
            ("rate", float("nan")),
            ("volatility", float("inf")),
            ("dividend", -1),
            ("volatility", 6),
            ("premium", -1),
            ("side", "short"),
        ]:
            with self.assertRaises(ValidationError):
                Inputs(**(vars(BASE) | {k: v}))
        for spot, strike in [(1e6, 0.01), (0.01, 1e6), (100, 100)]:
            params = Inputs(
                side="put",
                spot=spot,
                strike=strike,
                days=3650,
                rate=-0.2,
                dividend=1,
                volatility=5,
            )
            result = laboratory(params)
            self.assertTrue(math.isfinite(result["price"]))
            self.assertAlmostEqual(result["curve"][40]["price"], result["price"])
            for row in result["curve"]:
                self.assertTrue(all(math.isfinite(v) for v in row["greeks"].values()))
