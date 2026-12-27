"""Full repricing of hypothetical positions against one synthetic snapshot."""

from collections import defaultdict
from dataclasses import replace
from math import fsum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .pricing import Model, evaluate


class Validated(BaseModel):
    model_config = ConfigDict(
        extra="forbid", strict=True, allow_inf_nan=False, str_strip_whitespace=True
    )


class Position(Validated):
    symbol: str = Field(pattern="^[A-Z]{1,6}$")
    kind: Literal["stock", "call", "put"]
    quantity: int = Field(ge=-10000, le=10000)
    entry: float = Field(ge=0, le=10_000_000)
    strike: float = Field(default=100, ge=0.01, le=1_000_000)
    days: int = Field(default=30, ge=1, le=3650)
    volatility: float = Field(default=0.25, ge=0.0001, le=5)
    rate: float = Field(default=0.0425, ge=-0.2, le=1)
    dividend: float = Field(default=0.005, ge=0, le=1)

    @model_validator(mode="after")
    def nonzero(self):
        if not self.quantity:
            raise ValueError("Use a non-zero quantity.")
        return self

    @property
    def units(self):
        return self.quantity * (1 if self.kind == "stock" else 100)


class Portfolio(Validated):
    positions: list[Position] = Field(max_length=100)
    move: float = Field(default=-0.1, ge=-0.95, le=2)
    shift: float = Field(default=0.05, ge=-5, le=5)
    elapsed: int = Field(default=0, ge=0, le=3650)
    target: str = Field(default="", max_length=6)

    @model_validator(mode="after")
    def validate_target(self):
        if self.target and not any(p.symbol == self.target for p in self.positions):
            raise ValueError("Choose an underlying in the portfolio.")
        return self


def risk(book: Portfolio, prices: dict[str, float]):
    if any(p.symbol not in prices for p in book.positions):
        raise ValueError("Unsupported underlying. Use a demo stock or ETF.")
    legs = book.positions
    models = [
        None
        if p.kind == "stock"
        else Model(
            p.kind, prices[p.symbol], p.strike, p.days, p.volatility, p.rate, p.dividend
        )
        for p in legs
    ]
    limit = min((m.days for m in models if m), default=365)
    if book.elapsed > limit:
        raise ValueError("Time horizon exceeds the first expiration.")
    rows = []
    groups = defaultdict(list)
    for p, m in zip(legs, models):
        spot = prices[p.symbol]
        if m:
            point = evaluate(m)
            mark = point["price"]
            greeks = {k: v * p.units for k, v in point["greeks"].items()}
        else:
            mark = spot
            greeks = {
                "delta": p.units,
                "gamma": 0.0,
                "vega": 0.0,
                "theta": 0.0,
                "rho": 0.0,
            }
        row = {
            "spot": spot,
            "mark": mark,
            "value": mark * p.units,
            "pnl": (mark - p.entry) * p.units,
            **greeks,
            "dollar_delta": greeks["delta"] * spot,
            "gamma_1pct": 0.5 * greeks["gamma"] * (spot * 0.01) ** 2,
        }
        rows.append(row)
        groups[p.symbol].append(row)

    def reprice(move, shift, elapsed, detail=False):
        changes = []
        for p, m, row in zip(legs, models, rows):
            affected = not book.target or book.target == p.symbol
            spot = row["spot"] * (1 + move if affected else 1)
            if m:
                vol = m.volatility + (shift if affected else 0)
                if elapsed < m.days and not 0 <= vol <= 5:
                    return None
                mark = evaluate(
                    replace(m, spot=spot, volatility=vol, days=m.days - elapsed), False
                )["price"]
            else:
                mark = spot
            change = (mark - row["mark"]) * p.units
            if detail:
                row["stress"] = change
            changes.append(change)
        return fsum(changes)

    if reprice(book.move, book.shift, book.elapsed, True) is None:
        raise ValueError("The selected shock moves volatility outside 0–500%.")

    def sums(items, keys):
        return {k: fsum(r[k] for r in items) for k in keys}

    keys = [
        "value",
        "pnl",
        "dollar_delta",
        "gamma_1pct",
        "theta",
        "vega",
        "rho",
        "stress",
    ]
    totals = sums(rows, keys)
    totals["gross"] = fsum(abs(r["value"]) for r in rows)
    exposures = [
        {"symbol": name, **sums(items, [*keys, "delta", "gamma"])}
        for name, items in groups.items()
    ]
    exposures.sort(key=lambda r: abs(r["dollar_delta"]), reverse=True)
    moves = [-0.20, -0.10, -0.05, 0.0, 0.05, 0.10, 0.20]
    shifts = [0.15, 0.10, 0.05, 0.0, -0.05, -0.10, -0.15]
    matrix = [[reprice(x, v, book.elapsed) for x in moves] for v in shifts]
    decay = [
        {"day": d, "change": reprice(0, 0, d)}
        for d in sorted({round(i * limit / 40) for i in range(41)} | {book.elapsed})
    ]
    return {
        "rows": rows,
        "totals": totals,
        "exposures": exposures,
        "limit": limit,
        "moves": moves,
        "shifts": shifts,
        "matrix": matrix,
        "decay": decay,
    }
