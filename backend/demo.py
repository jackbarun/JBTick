"""Deterministic UI fixtures. No vendor observations or simulated trade execution."""

from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from random import Random

from .market import Bar, Period, Quote, Snapshot

# Display name, venue, mock last, previous close, volume in millions.
INDICES = {
    "SPX": ("S&P 500", "Index", 5911.69, 5868.72, None),
    "NDX": ("Nasdaq 100", "Index", 21340.99, 21072.87, None),
    "DJI": ("Dow Jones", "Index", 42270.07, 42395.13, None),
    "RUT": ("Russell 2000", "Index", 2098.56, 2087.04, None),
    "VIX": ("CBOE VIX", "Index", 18.57, 19.44, None),
}
EQUITIES = {
    "AAPL": ("Apple Inc.", "NASDAQ", 214.63, 210.79, 58.42),
    "MSFT": ("Microsoft", "NASDAQ", 460.36, 457.23, 21.87),
    "NVDA": ("NVIDIA", "NASDAQ", 139.42, 135.13, 216.57),
    "TSLA": ("Tesla", "NASDAQ", 346.46, 351.9, 88.74),
    "AMZN": ("Amazon", "NASDAQ", 205.01, 202.76, 41.28),
    "GOOGL": ("Alphabet", "NASDAQ", 172.75, 173.5, 32.18),
    "META": ("Meta Platforms", "NASDAQ", 647.49, 634.28, 13.76),
    "NFLX": ("Netflix", "NASDAQ", 1204.15, 1215.54, 3.29),
    "AMD": ("AMD", "NASDAQ", 113.92, 108.51, 54.6),
    "PLTR": ("Palantir", "NASDAQ", 129.22, 124.05, 81.12),
    "AVGO": ("Broadcom", "NASDAQ", 235.71, 227.19, 29.97),
    "JPM": ("JPMorgan Chase", "NYSE", 263.23, 264.86, 8.74),
    "XOM": ("Exxon Mobil", "NYSE", 101.24, 105.19, 18.49),
    "BA": ("Boeing", "NYSE", 204.74, 210.45, 8.9),
    "DIS": ("Walt Disney", "NYSE", 111.14, 113.34, 11.23),
    "KO": ("Coca-Cola", "NYSE", 71.02, 70.07, 14.05),
}
SECTORS = {
    "XLK": ("Technology", 231.19, 225.63),
    "XLC": ("Communication", 104.32, 102.45),
    "XLY": ("Discretionary", 211.54, 208.47),
    "XLF": ("Financials", 51.92, 51.48),
    "XLV": ("Health Care", 132.63, 133.39),
    "XLE": ("Energy", 83.01, 84.27),
    "XLI": ("Industrials", 146.78, 145.14),
    "XLP": ("Staples", 82.12, 81.79),
    "XLRE": ("Real Estate", 42.04, 42.16),
    "XLU": ("Utilities", 79.46, 80.17),
    "XLB": ("Materials", 86.86, 86.69),
}
FUNDS = {
    "SPY": ("SPDR S&P 500", "NYSE Arca", 590.21, 585.94, 57.36),
    "QQQ": ("Invesco QQQ", "NASDAQ", 519.14, 512.59, 37.44),
    "IWM": ("iShares Russell 2000", "NYSE Arca", 208.41, 207.32, 28.18),
    **{
        k: (name, "NYSE Arca", last, prev, 8.2 + i)
        for i, (k, (name, last, prev)) in enumerate(SECTORS.items())
    },
}
UNIVERSE = INDICES | EQUITIES | FUNDS
END = date(2025, 5, 30)
CLOSE = datetime(2025, 5, 30, 16, tzinfo=timezone(timedelta(hours=-4)))
HOLIDAYS = {
    "2024-06-19",
    "2024-07-04",
    "2024-09-02",
    "2024-11-28",
    "2024-12-25",
    "2025-01-01",
    "2025-01-09",
    "2025-01-20",
    "2025-02-17",
    "2025-04-18",
    "2025-05-26",
}
DAYS = [
    d
    for i in range(365, -1, -1)
    if (d := END - timedelta(days=i)).weekday() < 5 and str(d) not in HOLIDAYS
]


def close_time(day: date) -> datetime:
    """Eastern time for the frozen demo year, including short sessions."""
    winter = date(2024, 11, 3) <= day < date(2025, 3, 9)
    offset = timezone(timedelta(hours=-5 if winter else -4))
    short = str(day) in {"2024-07-03", "2024-11-29", "2024-12-24"}
    return datetime(day.year, day.month, day.day, 13 if short else 16, tzinfo=offset)


# All demo instruments share this exchange calendar. Compute each timestamp once.
SESSION_ENDS = tuple(int(close_time(day).timestamp()) for day in DAYS)


def combine(bars: list[Bar]) -> Bar:
    vol = None if bars[0].volume is None else sum(b.volume or 0 for b in bars)
    return Bar(
        bars[-1].time,
        bars[0].open,
        max(b.high for b in bars),
        min(b.low for b in bars),
        bars[-1].close,
        vol,
    )


@lru_cache(maxsize=len(UNIVERSE))
def series(symbol: str):
    rng = Random(symbol)
    _, _, last, previous, volume = UNIVERSE[symbol]
    closes = [last, previous]
    if symbol == "AAPL":
        closes += [
            209.82,
            212.75,
            211.44,
            207.86,
            206.52,
            204.51,
            206.70,
            205.68,
            202.18,
            203.26,
            201.79,
            197.63,
            195.02,
            196.17,
            199.75,
            200.82,
            198.14,
            197.67,
            195.23,
            196.45,
        ]
    while len(closes) <= len(DAYS):
        closes.append(round(closes[-1] * rng.uniform(0.975, 1.024), 2))
    closes.reverse()
    daily, intraday = [], []
    for i, day in enumerate(DAYS):
        count = 78 if day.month == 5 and day.year == 2025 else 1
        total = (
            round(volume * 1e6 * (1 if day == END else rng.uniform(0.5, 1.6)))
            if volume
            else 0
        )
        weights = [
            rng.lognormvariate(0, 0.64) * (1 + 3 * (j / count - 0.5) ** 2)
            for j in range(count)
        ]
        remaining, scale = total, total / sum(weights)
        price = round(closes[i] * rng.uniform(0.995, 1.005), 2)
        bars = []
        # Bridge a noisy path to the prescribed close. Prior days need only a single daily bar.
        session_close = SESSION_ENDS[i]
        for j, weight in enumerate(weights):
            target = closes[i + 1]
            noise = rng.gauss(0, 0.00155) * target if j < count - 1 else 0
            end = round(price + (target - price) / (count - j) + noise, 2)
            wick = target * (0.0008 if count > 1 else 0.006)
            high = round(max(price, end) + wick * rng.random(), 2)
            low = round(min(price, end) - wick * rng.random(), 2)
            t = session_close - (count - j - 1) * 300
            size = round(weight * scale) if j < count - 1 else remaining
            bars.append(Bar(t, price, high, low, end, size if volume else None))
            remaining -= size
            price = end
        daily.append(combine(bars))
        if count > 1:
            intraday.append(bars)
    return daily, intraday


class DemoProvider:
    @staticmethod
    @lru_cache(maxsize=1)
    def snapshot():
        instruments = []
        for symbol, (name, venue, _, previous, _) in UNIVERSE.items():
            daily, intraday = series(symbol)
            kind = (
                "Index" if symbol in INDICES else "ETF" if symbol in FUNDS else "Equity"
            )
            instruments.append(
                Quote(
                    symbol,
                    name,
                    venue,
                    kind,
                    previous,
                    daily[-1],
                    [b.close for b in intraday[-1]],
                )
            )
        return Snapshot("JBTick Demo", "synthetic", CLOSE, "Market closed", instruments)

    def history(self, symbol: str, period: Period):
        daily, intraday = series(symbol)
        if period == "1D":
            return intraday[-1]
        if period in ("1M", "1W"):
            sessions = intraday if period == "1M" else intraday[-4:]
            step = 6 if period == "1M" else 2
            return [
                combine(session[i : i + step])
                for session in sessions
                for i in range(0, 78, step)
            ]
        start = {
            "3M": "2025-02-28",
            "6M": "2024-11-30",
            "YTD": "2025-01-01",
            "1Y": "2024-05-30",
        }[period]
        return [bar for day, bar in zip(DAYS, daily) if str(day) >= start]
