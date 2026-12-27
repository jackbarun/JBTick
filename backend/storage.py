import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .market import Period


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    watchlist: list[str] = [
        "AAPL",
        "MSFT",
        "NVDA",
        "TSLA",
        "AMZN",
        "GOOGL",
        "META",
        "NFLX",
    ]
    symbol: str = "AAPL"
    period: Period = "1M"
    style: Literal["area", "candles"] = "area"
    volume: bool = True
    average: bool = False
    initials: str = "JB"
    completed: list[str] = Field(default_factory=list, max_length=32)

    @field_validator("completed")
    @classmethod
    def lessons(cls, value):
        from .lessons import examples

        if len(value) != len(set(value)) or any(k not in examples() for k in value):
            raise ValueError("Invalid completed lessons")
        return value

    @field_validator("initials")
    @classmethod
    def valid_initials(cls, value):
        if not (value.isascii() and value.isalpha() and 1 <= len(value) <= 3):
            raise ValueError("Use one to three letters")
        return value.upper()

    @field_validator("watchlist")
    @classmethod
    def distinct(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("Duplicate symbol")
        return value


class Store:
    def __init__(self, path: Path):
        self.path = path

    def connect(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, settings TEXT NOT NULL)"
        )
        conn.execute("""CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL, name TEXT NOT NULL, payload TEXT NOT NULL,
            updated TEXT NOT NULL, revision INTEGER NOT NULL
        )""")
        return conn

    def read(self):
        with closing(self.connect()) as conn:
            row = conn.execute("SELECT settings FROM profile WHERE id=1").fetchone()
        return Preferences.model_validate_json(row[0]) if row else Preferences()

    def write(self, prefs: Preferences):
        with closing(self.connect()) as conn, conn:
            conn.execute(
                "INSERT OR REPLACE INTO profile VALUES(1, ?)",
                (prefs.model_dump_json(),),
            )

    def projects(self, kind):
        with closing(self.connect()) as conn:
            rows = conn.execute(
                "SELECT id,name,updated,revision FROM projects WHERE kind=? ORDER BY updated DESC,id DESC",
                (kind,),
            )
            return [
                {"id": i, "name": n, "updated": t, "revision": r} for i, n, t, r in rows
            ]

    def project(self, kind, identity):
        with closing(self.connect()) as conn:
            row = conn.execute(
                "SELECT name,updated,revision,payload FROM projects WHERE kind=? AND id=?",
                (kind, identity),
            ).fetchone()
        if row is None:
            raise LookupError("Record no longer exists.")
        return {
            "id": identity,
            "name": row[0],
            "updated": row[1],
            "revision": row[2],
            "payload": json.loads(row[3]),
        }

    def save_project(self, kind, name, payload, identity=None, revision=None):
        now = datetime.now(UTC).isoformat()
        packed = json.dumps(payload, allow_nan=False, separators=(",", ":"))
        with closing(self.connect()) as conn, conn:
            if identity is None:
                identity = conn.execute(
                    "INSERT INTO projects(kind,name,payload,updated,revision) VALUES(?,?,?,?,1)",
                    (kind, name, packed, now),
                ).lastrowid
                revision = 1
            else:
                updated = conn.execute(
                    "UPDATE projects SET name=?,payload=?,updated=?,revision=revision+1 WHERE id=? AND kind=? AND revision=?",
                    (name, packed, now, identity, kind, revision),
                )
                if not updated.rowcount:
                    raise LookupError(
                        "Another window changed this record. Reopen it or save a copy."
                    )
                revision += 1
        return {
            "id": identity,
            "name": name,
            "revision": revision,
            "updated": now,
            "payload": payload,
        }

    def delete_project(self, kind, identity, revision):
        with closing(self.connect()) as conn, conn:
            row = conn.execute(
                "DELETE FROM projects WHERE id=? AND kind=? AND revision=?",
                (identity, kind, revision),
            )
            if not row.rowcount:
                raise LookupError("Record changed or removed. Refresh the list.")
