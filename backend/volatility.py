"""Use a single book for every expiry. Keep rejected points and gaps explicit."""

import itertools
from collections import Counter
from math import log, sqrt
from statistics import stdev

from .chain import Book, analyse


def realised(bars, window):
    if len(bars) <= window:
        return None
    closes = [b.close for b in bars[-window - 1 :]]
    return stdev(log(b / a) for a, b in itertools.pairwise(closes)) * sqrt(252)


def surface(book: Book, bars=None):
    # Prefer the out-of-the-money side. Reject rather than substituting an ITM quote.
    rejected = Counter()
    slices = {}
    by_key = {(c.expiry, c.strike, c.side): c for c in book.contracts}
    for expiry, strike in sorted({(c.expiry, c.strike) for c in book.contracts}):
        days = (expiry - book.as_of.date()).days
        row = slices.setdefault(expiry, {"expiry": expiry, "days": days, "points": []})
        side = "put" if strike < book.spot else "call"
        c = by_key.get((expiry, strike, side))
        item = (
            analyse(c, book, days)
            if c
            else {"iv": None, "issue": "Missing preferred side."}
        )
        if item["issue"]:
            rejected[item["issue"]] += 1
        row["points"].append(
            {
                "strike": strike,
                "iv": item["iv"],
                "side": side,
                "issue": item["issue"],
                "time": c.quote_time if c else None,
            }
        )
    for row in slices.values():
        row["points"].sort(key=lambda p: p["strike"])
        good = [p for p in row["points"] if p["iv"] is not None]
        row["nearest"] = min(
            good, key=lambda p: abs(p["strike"] - book.spot), default=None
        )
    return {
        "slices": [slices[d] for d in sorted(slices)],
        "spot": book.spot,
        "source": book.source,
        "as_of": book.as_of,
        "spot_time": book.spot_time,
        "notes": book.notes,
        "rejected": dict(rejected),
        "realised": {
            str(n): realised(bars, n) if bars else None for n in (20, 60, 120)
        },
    }
