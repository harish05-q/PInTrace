"""Persistent incident records; SQLite offline, PostgreSQL through SQLAlchemy."""
import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class Store:
    def __init__(self, path=None, database_url=None):
        self.engine = None
        self.path = Path(path or os.getenv("PINTRACE_DB", ROOT / "data" / "pintrace.db"))
        if database_url:
            from sqlalchemy import create_engine
            self.engine = create_engine(database_url, pool_pre_ping=True)
        else:
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self.query("CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, created TEXT NOT NULL, body TEXT NOT NULL)")

    def query(self, sql, **params):
        if self.engine:
            from sqlalchemy import text
            with self.engine.begin() as connection:
                result = connection.execute(text(sql), params)
                return result.fetchall() if result.returns_rows else []
        from contextlib import closing
        with closing(sqlite3.connect(self.path, timeout=15)) as connection, connection:
            return connection.execute(sql, params).fetchall()

    def put(self, case):
        self.query("INSERT INTO cases(id, created, body) VALUES (:id, :created, :body) "
                   "ON CONFLICT(id) DO UPDATE SET body=excluded.body",
                   id=case["transaction"], created=case["created"], body=json.dumps(case))

    def get(self, id):
        rows = self.query("SELECT body FROM cases WHERE id=:id", id=id)
        return json.loads(rows[0][0]) if rows else None

    def list(self):
        return [json.loads(row[0]) for row in self.query("SELECT body FROM cases ORDER BY created DESC, id DESC")]

