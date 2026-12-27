"""Option snapshot types, deterministic fixtures, and quote-quality policy."""

from dataclasses import asdict, dataclass, replace
from datetime import date, datetime
from math import exp
from random import Random

from .pricing import Model, Side, evaluate, implied

RATE = 0.0425
DIVIDEND = 0.005


@dataclass(frozen=True)
class Contract:
    side: Side
    strike: float
    expiry: date
    bid: float | None
    ask: float | None
    last: float | None
    volume: int | None
    oi: int | None
    quote_time: datetime | None
    trade_time: datetime | None


@dataclass
class Book:
    source: str
    spot: float
    spot_time: datetime
    as_of: datetime
    contracts: list[Contract]
    notes: list[str]


def synthetic(symbol: str, spot: float, now: datetime):
    rng = Random(symbol + "-chain")
    interval = next(
        step for step in [0.25, 0.5, 1, 2.5, 5, 10, 20, 25, 50] if spot / step <= 100
    )
    contracts = []
    for expiry in [
        date(2025, 6, 6),
        date(2025, 6, 20),
        date(2025, 7, 18),
        date(2025, 8, 15),
        date(2025, 9, 19),
        date(2025, 12, 19),
    ]:
        days = (expiry - now.date()).days
        for i in range(-14, 15):
            strike = interval * (round(spot / interval) + i)
            skew = strike / spot - 1
            vol = 0.239 + 0.055 * exp(-days / 36) - 0.21 * skew + 1.6 * skew**2
            for side in ["call", "put"]:
                m = Model(side, spot, strike, days, vol, RATE, DIVIDEND)
                fair = evaluate(m, False)["price"]
                spread = round(max(0.01, spot * 0.00024 + abs(i) * 0.005), 2)
                bid = max(0.0, round(fair - spread, 2))
                ask = round(fair + spread, 2)
                activity = int(60000 / (abs(i) + 2))
                contracts.append(
                    Contract(
                        side,
                        strike,
                        expiry,
                        bid,
                        ask,
                        round(rng.uniform(bid, ask), 2),
                        rng.randint(0, activity),
                        rng.randint(1, activity * 3),
                        now,
                        now,
                    )
                )
    return Book("demo", spot, now, now, contracts, [])


def analyse(c: Contract, book: Book, days: float):
    mid = iv = greeks = issue = None
    if c.bid is None or c.ask is None:
        issue = "Missing bid or ask."
    elif c.bid > c.ask:
        issue = "Crossed quote."
    elif c.bid <= 0:
        issue = "No positive bid."
    else:
        mid = (c.bid + c.ask) / 2
        if c.quote_time is None:
            issue = "Missing quote time."
        elif any(
            not -60 <= (book.as_of - t).total_seconds() <= 900
            for t in (book.spot_time, c.quote_time)
        ):
            issue = "Spot or quote stale at capture, or timestamp inconsistent."
        elif abs((book.spot_time - c.quote_time).total_seconds()) > 300:
            issue = "Spot and quote more than five minutes apart."
        elif (c.ask - c.bid) / mid > 0.5:
            issue = "Spread exceeds 50% of midpoint."
        else:
            model = Model(c.side, book.spot, c.strike, days, 0.0, RATE, DIVIDEND)
            iv, issue = implied(model, mid)
            if iv is not None:
                greeks = evaluate(replace(model, volatility=iv))["greeks"]
    return {**asdict(c), "mid": mid, "iv": iv, "greeks": greeks, "issue": issue}


def report(book: Book, expiry: date | None):
    expiries = sorted({c.expiry for c in book.contracts})
    if not expiries:
        raise ValueError("No supported contracts returned in the selected window.")
    if expiry and expiry not in expiries:
        raise ValueError("Expiration unavailable. Refresh the chain.")
    expiry = expiry or (expiries[1] if book.source == "demo" else expiries[0])
    days = (expiry - book.as_of.date()).days
    rows = {}
    for c in book.contracts:
        if c.expiry == expiry:
            row = rows.setdefault(
                c.strike, {"strike": c.strike, "call": None, "put": None}
            )
            row[c.side] = analyse(c, book, days)
    return {
        "expiry": expiry,
        "expiries": expiries,
        "days": days,
        "spot": book.spot,
        "spot_time": book.spot_time,
        "as_of": book.as_of,
        "source": book.source,
        "notes": book.notes,
        "rate": RATE,
        "dividend": DIVIDEND,
        "rows": sorted(rows.values(), key=lambda row: row["strike"]),
    }
