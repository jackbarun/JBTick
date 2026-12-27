from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .alpaca import Alpaca, FeedError
from .chain import report, synthetic
from .demo import DemoProvider
from .lessons import examples
from .market import Period, Provider
from .models import Comparison, compare, scenarios
from .pricing import Inputs, laboratory
from .projects import project_routes
from .storage import Preferences, Store
from .strategy import Strategy, strategy
from .volatility import surface

ROOT = Path(__file__).resolve().parents[1]


def create_app(provider: Provider, store: Store):
    app = FastAPI(title="JBTick", version="1.0.0")
    app.include_router(project_routes(store, provider, app.version))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request, exc):
        # Echoing rejected input can disclose private fields or re-encode NaN.
        detail = [{k: e[k] for k in ("loc", "msg", "type")} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": detail})

    @app.get("/api/lessons")
    def lessons():
        return examples()

    @app.get("/api/workspace")
    def workspace():
        return {"market": provider.snapshot(), "preferences": store.read()}

    @app.put("/api/preferences")
    def save(prefs: Preferences):
        allowed = {q.symbol for q in provider.snapshot().instruments}
        if not {prefs.symbol, *prefs.watchlist} <= allowed:
            raise HTTPException(422, "Unknown instrument")
        store.write(prefs)
        return prefs

    @app.get("/api/history/{symbol}")
    def history(symbol: str, period: Period):
        if symbol not in {q.symbol for q in provider.snapshot().instruments}:
            raise HTTPException(404, "Unknown instrument")
        return provider.history(symbol, period)

    app.state.alpaca = Alpaca()

    @app.post("/api/pricing")
    def pricing(inputs: Inputs):
        return laboratory(inputs)

    @app.post("/api/compare")
    def comparisons(inputs: Comparison):
        return compare(inputs)

    @app.post("/api/sensitivities")
    def sensitivities(inputs: Inputs, axis: Literal["days", "rate", "volatility"]):
        return scenarios(inputs, axis)

    @app.post("/api/strategy")
    def payoff(inputs: Strategy):
        return strategy(inputs)

    def book_for(symbol, feed):
        market = provider.snapshot()
        q = next(
            (
                item
                for item in market.instruments
                if item.symbol == symbol and item.kind != "Index"
            ),
            None,
        )
        if not q:
            raise HTTPException(404, "Choose a supported equity or ETF.")
        try:
            return (
                synthetic(symbol, q.latest.close, market.as_of)
                if feed == "demo"
                else app.state.alpaca.snapshot(symbol)
            )
        except FeedError as exc:
            raise HTTPException(exc.status, str(exc)) from None

    # Only generated data is immutable. Keep external snapshots on the feed's own TTL.
    @lru_cache(maxsize=32)
    def demo_bytes(symbol, kind, expiry):
        book = book_for(symbol, "demo")
        result = (
            surface(book, provider.history(symbol, "1Y"))
            if kind == "surface"
            else report(book, expiry)
        )
        return JSONResponse(jsonable_encoder(result)).body

    @app.get("/api/volatility/{symbol}")
    def volatility(symbol: str, feed: Literal["demo", "alpaca"]):
        if feed == "demo":
            return Response(
                demo_bytes(symbol, "surface", None), media_type="application/json"
            )
        return surface(book_for(symbol, feed))

    @app.get("/api/chain/{symbol}")
    def chain(symbol: str, feed: Literal["demo", "alpaca"], expiry: date | None = None):
        try:
            if feed == "demo":
                return Response(
                    demo_bytes(symbol, "chain", expiry), media_type="application/json"
                )
            return report(book_for(symbol, feed), expiry)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    bundle = ROOT / "frontend" / "dist"
    if bundle.is_dir():
        app.mount("/", StaticFiles(directory=bundle, html=True))
    return app


app = create_app(DemoProvider(), Store(ROOT / "data" / "workspace.sqlite3"))
