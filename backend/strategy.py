"""Common-expiration strategies. USD totals, standard 100-share option contracts."""

from math import exp, fsum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .pricing import Model, evaluate


class Strict(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class Leg(Strict):
    kind: Literal["call", "put", "stock"]
    quantity: int = Field(ge=-10000, le=10000)
    strike: float = Field(ge=0.01, le=1e6)
    entry: float | None = Field(default=None, ge=0, le=1e7)

    @property
    def units(self):
        return self.quantity * (1 if self.kind == "stock" else 100)


class Strategy(Strict):
    legs: list[Leg] = Field(min_length=1, max_length=12)
    spot: float = Field(ge=0.01, le=1e6)
    days: int = Field(ge=1, le=3650)
    elapsed: int = Field(ge=0, le=3650)
    volatility: float = Field(ge=0.0001, le=5)
    shift: float = Field(ge=-5, le=5)
    rate: float = Field(ge=-0.2, le=1)
    dividend: float = Field(ge=0, le=1)

    @model_validator(mode="after")
    def validate_scenario(self):
        if self.elapsed > self.days:
            raise ValueError("Elapsed days exceed maturity.")
        if not 0.0001 <= self.volatility + self.shift <= 5:
            raise ValueError("Scenario volatility must be between 0.01% and 500%.")
        if any(l.quantity == 0 for l in self.legs):
            raise ValueError("Use a non-zero quantity or remove the leg.")
        return self


def strategy(s: Strategy):
    def model(leg, spot, days, vol):
        return Model(leg.kind, spot, leg.strike, days, vol, s.rate, s.dividend)

    greeks = dict.fromkeys(["delta", "gamma", "theta", "vega", "rho"], 0.0)
    entries = []
    for leg in s.legs:
        if leg.kind == "stock":
            fair = s.spot
            greeks["delta"] += leg.units
        else:
            priced = evaluate(model(leg, s.spot, s.days, s.volatility))
            fair = priced["price"]
            for key, sensitivity in priced["greeks"].items():
                greeks[key] += leg.units * sensitivity
        entries.append(fair if leg.entry is None else leg.entry)
    debit = fsum(l.units * p for l, p in zip(s.legs, entries) if l.kind != "stock")
    stock_cost = fsum(l.units * p for l, p in zip(s.legs, entries) if l.kind == "stock")

    def pnl(x, days=0):
        def value(leg):
            if leg.kind == "stock":
                return x
            if not days:
                return max(0, x - leg.strike if leg.kind == "call" else leg.strike - x)
            if not x:
                return (
                    leg.strike * exp(-s.rate * days / 365) if leg.kind == "put" else 0.0
                )
            return evaluate(model(leg, x, days, s.volatility + s.shift), False)["price"]

        return fsum([*(leg.units * value(leg) for leg in s.legs), -debit, -stock_cost])

    knots = sorted({0.0, *(l.strike for l in s.legs if l.kind != "stock")})
    values = [pnl(k) for k in knots]
    tail = sum(l.units for l in s.legs if l.kind != "put")
    roots = set()
    flat = []
    for i, (x, y) in enumerate(zip(knots, values)):
        end = knots[i + 1] if i + 1 < len(knots) else None
        slope = sum(
            l.units
            for l in s.legs
            if l.kind == "stock" or (l.kind == "call" and l.strike <= x)
        ) - sum(l.units for l in s.legs if l.kind == "put" and l.strike > x)
        if abs(y) < 1e-7:
            roots.add(x)
            if not slope:
                flat.append((x, end))
        elif slope:
            root = x - y / slope
            if root > x and (end is None or root < end):
                roots.add(root)
    lower = max(0, min([s.spot, *knots[1:]]) - 0.24 * s.spot)
    upper = max(s.spot, knots[-1]) + 0.24 * s.spot
    axis = sorted(
        {
            s.spot,
            *knots[1:],
            *(x for x in roots if lower <= x <= upper),
            *(lower + (upper - lower) * i / 160 for i in range(161)),
        }
    )
    return {
        "entries": entries,
        "premium": debit,
        "stock_cost": stock_cost,
        "greeks": greeks,
        "max_profit": None if tail > 0 else max(0, max(values)),
        "max_loss": None if tail < 0 else max(0, -min(values)),
        "roots": sorted(
            x
            for x in roots
            if not any(a <= x and (b is None or x <= b) for a, b in flat)
        ),
        "flat": flat,
        "curve": [
            {"spot": x, "expiry": pnl(x), "scenario": pnl(x, s.days - s.elapsed)}
            for x in axis
        ],
    }
