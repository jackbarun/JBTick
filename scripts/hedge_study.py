"""Rebuild the case-study table with python -m scripts.hedge_study."""

import csv
from pathlib import Path

from backend.research import Hedge, hedge


def study():
    for seed, cost, realised in [
        (42, 5, 0.20),
        (42, 0, 0.20),
        (42, 25, 0.20),
        (42, 5, 0.25),
        *((s, c, 0.20) for c in [5, 25] for s in [7, 101, 777, 2025]),
    ]:
        settings = Hedge(seed=seed, cost_bps=cost, realised=realised)
        for row in hedge(settings)["rows"]:
            yield {
                **settings.model_dump(),
                **{
                    key: round(value, 8)
                    for key, value in row.items()
                    if key != "counts"
                },
            }


if __name__ == "__main__":
    rows = list(study())
    with (Path(__file__).resolve().parents[1] / "docs" / "hedge-results.csv").open(
        "w", newline="", encoding="utf8"
    ) as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
