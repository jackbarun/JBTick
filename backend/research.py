"""Reproducible experiments. Never submit orders or obtain external data here."""

from dataclasses import replace
from math import erfc, exp, sqrt
from typing import Annotated, Literal

import numpy as np
from pydantic import Field

from .models import Comparison, compare
from .portfolio import Validated
from .pricing import Model, Side, evaluate, implied


class Hedge(Validated):
    mode: Literal["hedge"] = "hedge"
    side: Side = "call"
    spot: float = Field(default=100, ge=1, le=10000)
    strike: float = Field(default=100, ge=1, le=10000)
    sessions: int = Field(default=63, ge=5, le=252)
    volatility: float = Field(default=0.2, ge=0.01, le=1.5)
    realised: float = Field(default=0.2, ge=0.01, le=1.5)
    rate: float = Field(default=0.04, ge=-0.1, le=0.5)
    cost_bps: float = Field(default=5, ge=0, le=500)
    paths: int = Field(default=10000, ge=500, le=20000)
    seed: int = Field(default=42, ge=0, le=4294967295)


class Benchmark(Comparison):
    mode: Literal["models"] = "models"


class QuoteStudy(Validated):
    mode: Literal["quotes"] = "quotes"
    side: Side
    spot: float = Field(ge=0.01, le=1e6)
    days: int = Field(ge=1, le=3650)
    volatility: float = Field(ge=0.0001, le=5)
    rate: float = Field(ge=-0.2, le=1)
    dividend: float = Field(ge=0, le=1)
    source: str = Field(min_length=1, max_length=120)
    origin: Literal["synthetic", "manual"]
    quotes: list[Annotated[list[float], Field(min_length=2, max_length=2)]] = Field(
        min_length=1, max_length=80
    )


def deltas(stock, remaining, s: Hedge):
    t = remaining / 252
    d1 = (np.log(stock / s.strike) + (s.rate + 0.5 * s.volatility**2) * t) / (
        s.volatility * sqrt(t)
    )
    # Same erfc convention as the pricing engine, without a SciPy dependency.
    sign = 1 if s.side == "call" else -1
    return (
        sign
        * np.fromiter(map(erfc, -sign * d1 / sqrt(2)), dtype=float, count=len(stock))
        * 0.5
    )


def hedge(s: Hedge):
    """Short option hedged in shares. Costs are carried to maturity at the cash rate."""
    m = Model(s.side, s.spot, s.strike, 365 * s.sessions / 252, s.volatility, s.rate, 0)
    premium = evaluate(m)["price"]
    schedules = sorted({1, 3, 5, 10, 21, s.sessions} & set(range(1, s.sessions + 1)))
    rng = np.random.Generator(np.random.PCG64(s.seed))
    stock = np.full(s.paths, s.spot, dtype=float)
    initial = deltas(stock, s.sessions, s)
    shares = {k: initial for k in schedules}
    financing = exp(s.rate / 252)
    cash = {k: premium - initial * s.spot for k in schedules}
    turnover = {k: abs(initial) * s.spot for k in schedules}
    for day in range(1, s.sessions + 1):
        stock *= np.exp(
            (s.rate - 0.5 * s.realised**2) / 252
            + s.realised / sqrt(252) * rng.standard_normal(s.paths)
        )
        target = None
        for k in schedules:
            cash[k] *= financing
            turnover[k] *= financing
            if day == s.sessions or day % k == 0:
                if target is None:
                    target = (
                        np.zeros_like(stock)
                        if day == s.sessions
                        else deltas(stock, s.sessions - day, s)
                    )
                traded = (target - shares[k]) * stock
                cash[k] -= traded
                turnover[k] += np.abs(traded)
                shares[k] = target
    payoff = np.maximum(m.sign * (stock - s.strike), 0)
    exercised = int(np.count_nonzero(payoff))
    sparse = min(exercised, s.paths - exercised) < 30
    results = []
    distributions = []
    for k in schedules:
        gross = cash[k] - payoff
        cost = turnover[k] * (s.cost_bps / 10000)
        net = gross - cost
        distributions.append(net)
        p05, median, p95 = np.quantile(net, [0.05, 0.50, 0.95])
        results.append(
            {
                "interval": k,
                "trades": (s.sessions - 1) // k + 2,
                "gross": float(gross.mean()),
                "cost": float(cost.mean()),
                "net": float(net.mean()),
                "gross_sd": float(gross.std(ddof=1)),
                "sd": float(net.std(ddof=1)),
                "rmse": float(np.sqrt(np.mean(net**2))),
                "p05": float(p05),
                "p95": float(p95),
                "median": float(median),
                "mean_se": float(net.std(ddof=1) / sqrt(s.paths)),
            }
        )
    # Shared bins allow direct comparison. All terminal outcomes enter the counts.
    bottom, top = (
        min(float(a.min()) for a in distributions),
        max(float(a.max()) for a in distributions),
    )
    if top - bottom < 1e-8:
        bottom -= 0.01
        top += 0.01
    edges = np.linspace(bottom, top, 201)
    for row, net in zip(results, distributions):
        row["counts"] = np.histogram(net, bins=edges)[0].tolist()
    return {
        "exercised": exercised,
        "warning": "Fewer than 30 paths on one side of the strike. Tail risk and schedule rankings may be unreliable."
        if sparse
        else None,
        "premium": premium,
        "initial_delta": float(initial[0]),
        "rows": results,
        "edges": edges.tolist(),
    }


def quote_errors(s: QuoteStudy):
    rows = []
    if len({k for k, _ in s.quotes}) != len(s.quotes):
        raise ValueError("Enter only one premium per strike.")
    for strike, price in sorted(s.quotes):
        if not 0.01 <= strike <= 1e6 or not 0 <= price <= 1e7:
            raise ValueError("Invalid strike or premium.")
        m = Model(s.side, s.spot, strike, s.days, s.volatility, s.rate, s.dividend)
        fair = evaluate(m)["price"]
        iv, issue = implied(m, price)
        rows.append(
            {
                "strike": strike,
                "premium": price,
                "price": fair,
                "iv": iv,
                "issue": issue,
                "error": fair - price if iv is not None else None,
            }
        )
    errors = [r["error"] for r in rows if r["error"] is not None]
    return {
        "rows": rows,
        "count": len(errors),
        "bias": sum(errors) / len(errors) if errors else None,
        "mae": sum(map(abs, errors)) / len(errors) if errors else None,
        "rmse": sqrt(sum(e**2 for e in errors) / len(errors)) if errors else None,
    }


def experiment(s: Hedge | Benchmark | QuoteStudy):
    if isinstance(s, Hedge):
        return hedge(s)
    if isinstance(s, QuoteStudy):
        return quote_errors(s)
    result = compare(s)
    m = Model(**s.model_dump(include=set(Model.__annotations__)))
    result["sensitivity"] = [
        {"volatility": v, "price": evaluate(replace(m, volatility=v))["price"]}
        for v in sorted({s.volatility, *[i / 100 for i in range(0, 101, 5)]})
    ]
    return result
