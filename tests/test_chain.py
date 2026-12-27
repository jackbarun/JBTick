import os
import unittest
from dataclasses import replace
from datetime import datetime, timedelta
from unittest.mock import patch

import httpx

from backend.alpaca import NY, Alpaca, FeedError
from backend.chain import Book, Contract, analyse, report, synthetic
from backend.demo import CLOSE


class ChainTest(unittest.TestCase):
    def test_synthetic(self):
        book = synthetic("AAPL", 214.63, CLOSE)
        for expiry in {c.expiry for c in book.contracts}:
            chain = report(book, expiry)
            self.assertEqual(len(chain["rows"]), 29)
            for row in chain["rows"]:
                for side in ("call", "put"):
                    c = row[side]
                    if c["iv"] is None:
                        self.assertIsNotNone(c["issue"])
                    else:
                        self.assertIsNotNone(c["greeks"])
                        self.assertAlmostEqual(c["mid"], (c["bid"] + c["ask"]) / 2)
        self.assertRaises(ValueError, report, book, CLOSE.date())

    def test_bad_quotes(self):
        book = Book("alpaca", 100, CLOSE, CLOSE, [], [])
        c = Contract(
            "call",
            100,
            CLOSE.date() + timedelta(days=30),
            2,
            2.1,
            None,
            None,
            None,
            CLOSE,
            None,
        )
        for change in [
            {"bid": 0},
            {"ask": None},
            {"bid": 3},
            {"ask": 8},
            {"quote_time": None},
            {"quote_time": CLOSE - timedelta(minutes=7)},
            {"quote_time": CLOSE - timedelta(hours=2)},
            {"bid": 101, "ask": 102},
        ]:
            result = analyse(replace(c, **change), book, 30)
            self.assertTrue(result["issue"])
            self.assertIsNone(result["iv"])
            self.assertIsNone(result["greeks"])


@patch.dict(os.environ, {"APCA_API_KEY_ID": "test", "APCA_API_SECRET_KEY": "fixture"})
class FeedTest(unittest.TestCase):
    def test_pagination_cache_and_provenance(self):
        calls = []
        now = datetime.now(NY)
        expiry = (now + timedelta(days=30)).strftime("%y%m%d")

        def transport(request):
            self.assertEqual(request.method, "GET")
            self.assertEqual(request.headers["APCA-API-KEY-ID"], "test")
            calls.append(request.url)
            if "trades/latest" in request.url.path:
                self.assertEqual(request.url.params["feed"], "iex")
                return httpx.Response(
                    200, json={"trade": {"t": now.isoformat(), "p": 100}}
                )
            self.assertEqual(request.url.params["feed"], "indicative")
            second = "page_token" in request.url.params
            code = "AAPL" + expiry + ("P" if second else "C") + "00100000"
            return httpx.Response(
                200,
                json={
                    "snapshots": {
                        code: {
                            "latestQuote": {"bp": 2.3, "ap": 2.4, "t": now.isoformat()}
                        }
                    },
                    "next_page_token": None if second else "abc",
                },
            )

        feed = Alpaca(
            httpx.Client(
                base_url="https://test", transport=httpx.MockTransport(transport)
            )
        )
        book = feed.snapshot("AAPL")
        self.assertEqual(book.source, "alpaca")
        self.assertIs(book, feed.snapshot("AAPL"))
        self.assertEqual(len(calls), 3)
        row = report(book, None)["rows"][0]
        self.assertEqual(row["strike"], 100)
        for c in [row["put"], row["call"]]:
            self.assertIsNone(c["volume"])
            self.assertIsNone(c["oi"])
            self.assertIsNone(c["last"])
            self.assertIsNotNone(c["iv"])

    def test_rate_limit_errors_missing_keys(self):
        for status in [401, 403, 429, 500, 200]:
            calls = []

            def transport(req, calls=calls, status=status):
                calls.append(req.url)
                return httpx.Response(
                    status, text="sensitive", headers={"Retry-After": "50"}
                )

            feed = Alpaca(
                httpx.Client(
                    base_url="https://test", transport=httpx.MockTransport(transport)
                )
            )
            with self.assertRaises(FeedError) as raised:
                feed.snapshot("SPY")
            self.assertNotIn("sensitive", str(raised.exception))
            if status == 429:
                self.assertRaises(FeedError, feed.snapshot, "AAPL")
                self.assertEqual(len(calls), 1)
        with patch.dict(os.environ, {"APCA_API_SECRET_KEY": ""}):
            self.assertRaises(FeedError, Alpaca().snapshot, "AAPL")
