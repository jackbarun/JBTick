"""Provider contract. Quotes and bars are USD or index points, volume in shares."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal, NamedTuple, Protocol

Period = Literal["1D", "1W", "1M", "3M", "6M", "YTD", "1Y"]


class Bar(NamedTuple):
    # Close time as epoch seconds
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: int | None


@dataclass(frozen=True)
class Quote:
    symbol: str
    name: str
    exchange: str
    kind: Literal["Equity", "ETF", "Index"]
    previous: float
    latest: Bar
    spark: list[float]


@dataclass(frozen=True)
class Snapshot:
    source: str
    quality: Literal["synthetic", "indicative", "delayed", "live"]
    as_of: datetime
    session: str
    instruments: list[Quote]


class Provider(Protocol):
    def snapshot(self) -> Snapshot: ...
    def history(self, symbol: str, period: Period) -> list[Bar]: ...
