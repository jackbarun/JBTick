"""Read-only IEX trades and indicative option snapshots. No account or order routes."""

import os
import re
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from math import isfinite
from threading import Lock
from time import monotonic
from zoneinfo import ZoneInfo

import httpx

from .chain import Book, Contract

NY = ZoneInfo("America/New_York")


class FeedError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


def stamp(value):
    try:
        dt = datetime.fromisoformat(value)
        if dt.tzinfo is not None:
            return dt.astimezone(NY)
    except (TypeError, ValueError, OverflowError):
        pass
    return None


def price(value):
    if type(value) in (int, float) and 0 <= value <= 10_000_000 and isfinite(value):
        return value
    return None


def parse(symbol, code, data):
    match = re.fullmatch(re.escape(symbol) + r"(\d{6})([CP])(\d{8})", code)
    if not match or not isinstance(data, dict):
        return None
    try:
        expiry = datetime.strptime(match[1], "%y%m%d").date()
    except ValueError:
        return None
    strike = int(match[3]) / 1000
    q, t = data.get("latestQuote") or {}, data.get("latestTrade") or {}
    if not isinstance(q, dict) or not isinstance(t, dict) or strike < 0.01:
        return None
    return Contract(
        "call" if match[2] == "C" else "put",
        strike,
        expiry,
        price(q.get("bp")),
        price(q.get("ap")),
        price(t.get("p")),
        None,
        None,
        stamp(q.get("t")),
        stamp(t.get("t")),
    )


class Alpaca:
    def __init__(self, client=None):
        self.client = client or httpx.Client(
            base_url="https://data.alpaca.markets", timeout=8
        )
        self.key = os.getenv("APCA_API_KEY_ID")
        self.secret = os.getenv("APCA_API_SECRET_KEY")
        self.cache = {}
        self.lock = Lock()
        self.retry_after = 0.0

    def _get(self, path, params):
        key, secret = self.key, self.secret
        if not key or not secret:
            raise FeedError(
                "Alpaca credentials are missing. Start JBTick with the paper data launcher.",
                503,
            )
        if monotonic() < self.retry_after:
            raise FeedError("Rate limit in effect. Try again later.", 429)
        try:
            response = self.client.get(
                path,
                params=params,
                headers={"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret},
            )
            if response.status_code == 429:
                retry = response.headers.get("Retry-After", "60")
                try:
                    seconds = (
                        float(retry)
                        if retry.isdigit()
                        else (
                            parsedate_to_datetime(retry) - datetime.now(NY)
                        ).total_seconds()
                    )
                except (ValueError, TypeError, OverflowError):
                    seconds = 60
                self.retry_after = monotonic() + max(seconds, 1)
                raise FeedError(
                    "Alpaca rate limit reached. Wait before refreshing.", 429
                )
            if response.status_code in (401, 403):
                raise FeedError(
                    "Alpaca denied access. Check paper credentials and data entitlements.",
                    403,
                )
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict):
                raise FeedError("Unexpected response format.")
            return payload
        except (httpx.HTTPError, ValueError, OverflowError):
            raise FeedError(
                "Could not read Alpaca data. Check connectivity and credentials."
            ) from None

    def snapshot(self, symbol):
        with self.lock:
            cached = self.cache.get(symbol)
            if cached and monotonic() - cached[0] < 30:
                return cached[1]
            trade = self._get(
                f"/v2/stocks/{symbol}/trades/latest", {"feed": "iex"}
            ).get("trade")
            if not isinstance(trade, dict):
                raise FeedError("IEX trade unavailable.")
            spot = price(trade.get("p"))
            spot_time = stamp(trade.get("t"))
            if not spot_time or not spot or not 0.01 <= spot <= 1_000_000:
                raise FeedError("No usable IEX price and timestamp.")
            today = datetime.now(NY).date()
            params = {
                "feed": "indicative",
                "limit": 1000,
                "root_symbol": symbol,
                "expiration_date_gte": str(today + timedelta(days=1)),
                "expiration_date_lte": str(today + timedelta(days=90)),
                "strike_price_gte": round(0.75 * spot, 3),
                "strike_price_lte": round(1.25 * spot, 3),
            }
            contracts = {}
            notes = []
            for _ in range(4):
                page = self._get(f"/v1beta1/options/snapshots/{symbol}", params)
                if not isinstance(page.get("snapshots"), dict):
                    raise FeedError("Options snapshot unavailable.")
                for code, row in page["snapshots"].items():
                    c = parse(symbol, code, row)
                    if c and 1 <= (c.expiry - today).days <= 90:
                        contracts[code] = c
                    elif not notes:
                        notes.append("Some unsupported or malformed contracts omitted.")
                token = page.get("next_page_token")
                if not token:
                    break
                if not isinstance(token, str) or token == params.get("page_token"):
                    raise FeedError("Invalid continuation token. Refresh the snapshot.")
                params["page_token"] = token
            else:
                notes.append("Partial chain. Four-page retrieval limit reached.")
            now = datetime.now(NY)
            if not contracts:
                raise FeedError(
                    "No supported contracts returned in the selected window."
                )
            if now.date() != today:
                raise FeedError("Session date changed. Refresh the chain.")
            if not -60 <= (now - spot_time).total_seconds() <= 900:
                notes.append("IEX trade stale or inconsistent. IV and Greeks withheld.")
            book = Book("alpaca", spot, spot_time, now, list(contracts.values()), notes)
            self.cache[symbol] = (monotonic(), book)
            return book
