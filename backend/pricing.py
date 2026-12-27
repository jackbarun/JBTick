"""European Black–Scholes–Merton. Money is USD per share, inputs are decimal rates."""

from dataclasses import dataclass, replace
from math import erfc, exp, log, pi, sqrt
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Side = Literal["call", "put"]


class Inputs(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    side: Side
    spot: float = Field(ge=0.01, le=1_000_000)
    strike: float = Field(ge=0.01, le=1_000_000)
    days: float = Field(ge=0, le=3650)
    volatility: float = Field(ge=0, le=5)
    rate: float = Field(ge=-0.2, le=1)
    dividend: float = Field(ge=0, le=1)
    premium: float | None = Field(default=None, ge=0, le=10_000_000)

    @field_validator("days", "volatility")
    @classmethod
    def reject_subnormal(cls, value):
        if 0 < value < 1e-10:
            raise ValueError("Use zero or a value of at least 1e-10.")
        return value


@dataclass(frozen=True)
class Model:
    side: Side
    spot: float
    strike: float
    days: float
    volatility: float
    rate: float
    dividend: float

    @property
    def sign(self):
        return 1 if self.side == "call" else -1

    @property
    def intrinsic(self):
        return max(self.sign * (self.spot - self.strike), 0.0)

    def discounted(self):
        t = self.days / 365
        return self.spot * exp(-self.dividend * t), self.strike * exp(-self.rate * t)

    def bounds(self):
        a, b = self.discounted()
        return max(self.sign * (a - b), 0.0), a if self.side == "call" else b


def cdf(z):
    return 0.5 * erfc(-z / sqrt(2))


def evaluate(m: Model, with_greeks=True):
    a, b = m.discounted()
    t = m.days / 365
    root = sqrt(t)
    width = m.volatility * root
    if width == 0:
        return {"price": m.bounds()[0], "greeks": None}
    d1 = log(a / b) / width + width / 2
    d2 = d1 - width
    # Evaluate the out-of-the-money side first to limit cancellation in the tails.
    s = 1 if a <= b else -1
    otm = max(0.0, s * (a * cdf(s * d1) - b * cdf(s * d2)))
    price = otm + max(m.sign * (a - b), 0.0)
    if not with_greeks:
        return {"price": price}
    s = m.sign
    n1, n2 = cdf(s * d1), cdf(s * d2)
    pdf = exp(-0.5 * d1 * d1) / sqrt(2 * pi)
    greeks = {
        "delta": s * a / m.spot * n1,
        "gamma": a / m.spot * pdf / (m.spot * width),
        "theta": (
            -a * pdf * m.volatility / (2 * root)
            + s * (m.dividend * a * n1 - m.rate * b * n2)
        )
        / 365,
        "vega": a * pdf * root / 100,
        "rho": s * b * t * n2 / 100,
    }
    return {"price": price, "greeks": greeks}


def implied(m: Model, premium: float):
    """Monotone bounded inversion. Refuse boundary prices without a stable finite IV."""
    if not m.days:
        return None, "IV is undefined at expiry."
    low, high = m.bounds()
    tol = max(1e-10, high * 1e-13)
    if premium < low - tol or premium > high + tol:
        return None, "Outside European no-arbitrage bounds."
    if premium <= low + tol or premium >= high - tol:
        return None, "At a pricing bound. No reliable positive IV."
    left, right = 0.0, 5.0
    if evaluate(replace(m, volatility=right), False)["price"] < premium - tol:
        return None, "IV exceeds the 500% search limit."
    for _ in range(46):
        mid = (left + right) / 2
        if evaluate(replace(m, volatility=mid), False)["price"] < premium:
            left = mid
        else:
            right = mid
    return (left + right) / 2, None


def laboratory(inputs: Inputs):
    model = Model(**inputs.model_dump(exclude={"premium"}))
    result = evaluate(model)
    iv, error = (
        (None, None) if inputs.premium is None else implied(model, inputs.premium)
    )
    curve = []
    for i in range(81):
        scenario = replace(model, spot=model.spot * (0.6 + i / 100))
        curve.append(
            {"spot": scenario.spot, "payoff": scenario.intrinsic, **evaluate(scenario)}
        )
    return {
        **result,
        "intrinsic": model.intrinsic,
        "bounds": model.bounds(),
        "iv": iv,
        "error": error,
        "curve": curve,
    }
