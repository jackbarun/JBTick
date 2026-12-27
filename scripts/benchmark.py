"""In-process demo timing. Excludes network and browser work."""

import asyncio
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter

import httpx

from backend.main import DemoProvider, Store, create_app


async def benchmark():
    with TemporaryDirectory() as folder:
        app = create_app(DemoProvider(), Store(Path(folder) / "bench.db"))
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            for path in [
                "workspace",
                "chain/AAPL?feed=demo",
                "volatility/AAPL?feed=demo",
            ]:
                times = []
                for _ in range(7):
                    start = perf_counter()
                    result = await client.get("/api/" + path)
                    times.append((perf_counter() - start) * 1000)
                    result.raise_for_status()
                print(
                    f"{path} first {times[0]:.2f} ms, warm median {median(times[1:]):.2f} ms"
                )
        app.state.alpaca.client.close()


if __name__ == "__main__":
    asyncio.run(benchmark())
