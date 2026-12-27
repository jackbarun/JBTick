"""Local research notebooks and hypothetical portfolio endpoints."""

from typing import Annotated, Literal

import numpy as np
from fastapi import APIRouter, HTTPException, Response
from pydantic import Field

from .portfolio import Portfolio, Validated, risk
from .reports import Note
from .research import Benchmark, Hedge, QuoteStudy, experiment

Kind = Literal["portfolio", "research"]
Study = Annotated[Hedge | Benchmark | QuoteStudy, Field(discriminator="mode")]
Name = Annotated[str, Field(min_length=1, max_length=64)]


class SaveBook(Validated):
    name: Name
    id: int | None = None
    revision: int | None = None
    inputs: Portfolio


class Run(Validated):
    inputs: Study
    save_as: Name | None = None


def project_routes(store, provider, version):
    router = APIRouter(prefix="/api")

    @router.get("/projects/{kind}")
    def listing(kind: Kind):
        return store.projects(kind)

    @router.get("/projects/{kind}/{identity}")
    def load(kind: Kind, identity: int):
        try:
            return store.project(kind, identity)
        except LookupError as exc:
            raise HTTPException(404, str(exc)) from None

    @router.delete("/projects/{kind}/{identity}")
    def remove(kind: Kind, identity: int, revision: int):
        try:
            store.delete_project(kind, identity, revision)
        except LookupError as exc:
            raise HTTPException(409, str(exc)) from None
        return {"removed": True}

    @router.post("/risk")
    def compute(inputs: Portfolio):
        market = provider.snapshot()
        prices = {
            q.symbol: q.latest.close for q in market.instruments if q.kind != "Index"
        }
        try:
            return risk(inputs, prices)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    @router.post("/portfolios")
    def save(request: SaveBook):
        compute(request.inputs)
        try:
            return store.save_project(
                "portfolio",
                request.name,
                {
                    "inputs": request.inputs.model_dump(),
                    "version": version,
                    "as_of": provider.snapshot().as_of.isoformat(),
                },
                request.id,
                request.revision,
            )
        except LookupError as exc:
            raise HTTPException(409, str(exc)) from None

    @router.post("/research")
    def run(request: Run):
        try:
            result = experiment(request.inputs)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        record = {
            "inputs": request.inputs.model_dump(),
            "result": result,
            "version": version,
            "numpy": np.__version__,
        }
        if request.save_as:
            return store.save_project("research", request.save_as, record)
        return {"payload": record}

    def pdf(record):
        try:
            content = Note(record).render()
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        return Response(
            content,
            media_type="application/pdf",
            headers={
                "Content-Disposition": "attachment; filename=JBTick-research.pdf",
                "Cache-Control": "no-store",
            },
        )

    @router.post("/reports")
    def current_report(inputs: Study):
        return pdf(run(Run(inputs=inputs)))

    @router.get("/reports/{identity}")
    def saved_report(identity: int):
        return pdf(load("research", identity))

    return router
