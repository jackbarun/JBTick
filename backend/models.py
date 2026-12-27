"""Independent finite-step and sampling estimators for the pricing lab."""

from dataclasses import replace
from math import exp, expm1, sqrt

import numpy as np
from pydantic import Field

from .pricing import Inputs, Model, evaluate


class Comparison(Inputs):
    steps: int = Field(ge=2, le=1500)
    paths: int = Field(ge=1000, le=1000000)
    seed: int = Field(ge=0, le=4294967295)


def tree(m: Model, steps: int):
    """Simultaneous CRR rollback. Exercise at every node including the root."""
    dt = m.days / 365 / steps
    jump = m.volatility * sqrt(dt)
    if not jump:
        times = np.arange(steps + 1) * dt
        values = np.maximum(
            m.sign
            * (
                m.spot * np.exp(-m.dividend * times)
                - m.strike * np.exp(-m.rate * times)
            ),
            0,
        )
        return float(values[-1]), float(values.max())
    prob = expm1((m.rate - m.dividend) * dt + jump) / expm1(2 * jump)
    if not 0 < prob < 1:
        raise ValueError(
            "CRR probability outside (0,1). Increase the step count or check volatility and carry."
        )
    discount = exp(-m.rate * dt)
    # A single log-price grid contains every recombining level.
    stock = m.spot * np.exp(np.arange(-steps, steps + 1) * jump)
    payoff = m.sign * (stock - m.strike)
    values = np.maximum(payoff[::2], 0)
    euro = american = values
    for n in range(steps - 1, -1, -1):
        euro = discount * ((1 - prob) * euro[:-1] + prob * euro[1:])
        hold = discount * ((1 - prob) * american[:-1] + prob * american[1:])
        american = np.maximum(hold, payoff[steps - n : steps + n + 1 : 2])
    return float(euro[0]), float(american[0])


def simulate(m: Model, paths: int, seed: int):
    t = m.days / 365
    width = m.volatility * sqrt(t)
    if width > 2:
        return (
            [],
            "Total volatility exceeds 200%. Rare tails make this simple simulation unreliable.",
        )
    z = np.random.Generator(np.random.PCG64(seed)).standard_normal(paths)
    a, b = m.discounted()
    payoffs = np.maximum(m.sign * (a * np.exp(width * z - 0.5 * width**2) - b), 0)
    series = []
    for n in sorted({paths * i // 10 for i in range(1, 11)}):
        sample = payoffs[:n]
        value = float(sample.mean())
        se = float(sample.std(ddof=1) / sqrt(n)) if width else 0.0
        # A zero-variance stochastic sample is not evidence of an exact price.
        usable = not width or (se > 0 and np.count_nonzero(sample) >= 30)
        series.append(
            {
                "n": n,
                "price": value,
                "se": se if usable else None,
                "low": value - 1.96 * se if usable else None,
                "high": value + 1.96 * se if usable else None,
            }
        )
    warning = (
        None
        if series[-1]["se"] is not None
        else "Too few positive payoffs or no sample variation. Interval withheld."
    )
    return series, warning


def compare(inputs: Comparison):
    m = Model(**inputs.model_dump(include=set(Model.__annotations__)))
    lattice = []
    issue = None
    for n in sorted({max(2, inputs.steps * i // 10) for i in range(1, 11)}):
        try:
            european, american = tree(m, n)
            lattice.append({"n": n, "european": european, "american": american})
        except ValueError as exc:
            if n == inputs.steps:
                issue = str(exc)
    mc, warning = simulate(m, inputs.paths, inputs.seed)
    return {
        "benchmark": evaluate(m)["price"],
        "tree": lattice,
        "simulation": mc,
        "tree_issue": issue,
        "mc_issue": warning,
    }


def scenarios(inputs: Inputs, axis: str):
    """Reprice a local grid. Use one-sided samples near the domain boundaries."""
    m = Model(**inputs.model_dump(include=set(Model.__annotations__)))
    step, lower, upper = {
        "volatility": (0.025, 0, 5),
        "rate": (0.005, -0.2, 1),
        "days": (max(1, round(m.days / 8)), 0, 3650),
    }[axis]
    # Clip offsets by dropping out-of-range rows rather than duplicating endpoints.
    levels = [getattr(m, axis) + step * j for j in range(-8, 9)]
    levels = sorted(
        sorted(
            [v for v in levels if lower <= v <= upper],
            key=lambda v: abs(v - getattr(m, axis)),
        )[:9],
        reverse=True,
    )
    spots = [m.spot * (1 + 0.05 * j) for j in range(-4, 5)]
    return {
        "spots": spots,
        "levels": levels,
        "grid": [
            [evaluate(replace(m, spot=x, **{axis: v})) for x in spots] for v in levels
        ],
    }
