"""Small deterministic worked examples, in dollars per share unless specified."""

from dataclasses import replace
from functools import lru_cache
from math import sqrt

from .models import simulate, tree
from .pricing import Model, evaluate

BASE = Model("call", 100, 100, 365, 0.2, 0.05, 0)


@lru_cache(maxsize=1)
def examples():
    prices = list(range(70, 131))
    rows = {}

    def series(key, xs, focus, calculate):
        rows[key] = {
            "xs": list(xs),
            "index": xs.index(focus),
            "values": [calculate(x) for x in xs],
        }

    def greek(k, spot):
        return evaluate(replace(BASE, spot=spot))["greeks"][k]

    def value(**changes):
        return evaluate(replace(BASE, **changes))["price"]

    series("call", prices, 115, lambda x: max(x - 100, 0) - 5)
    series("put", prices, 85, lambda x: max(100 - x, 0) - 4)
    series("money", prices, 103, lambda x: max(x - 100, 0))
    series("quotes", range(10, 111, 5), 40, lambda x: 4 + x / 200)
    series("delta", prices, 100, lambda x: greek("delta", x))
    series("gamma", prices, 100, lambda x: greek("gamma", x))
    series("theta", range(91), 30, lambda x: value(days=90 - x))
    series("vega", range(5, 61), 21, lambda x: value(volatility=x / 100))
    series("rho", range(-2, 13), 6, lambda x: value(rate=x / 100))
    series("iv", range(10, 61), 25, lambda x: x / sqrt(252))
    series("bsm", prices, 100, lambda x: value(spot=x))
    series("tree", range(2, 61), 20, lambda x: tree(BASE, x)[0])
    mc, _ = simulate(BASE, 100000, 42)
    rows["mc"] = {
        "xs": [r["n"] for r in mc],
        "index": 4,
        "values": [r["price"] for r in mc],
    }
    series("spread", prices, 108, lambda x: max(x - 100, 0) - max(x - 110, 0) - 3)
    series("hedge", prices, 100, lambda x: 100 * greek("delta", x))
    return rows
