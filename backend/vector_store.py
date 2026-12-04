"""Exact cosine pre-ranking backed by pgvector in the PostgreSQL profile."""
import hashlib
import json
import os
from functools import lru_cache


@lru_cache(maxsize=1)
def engine():
    from sqlalchemy import create_engine
    return create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)


def rank_vectors(corpus, vectors, query, mode):
    from sqlalchemy import text

    revision = hashlib.sha256(json.dumps([mode, corpus], sort_keys=True).encode()).hexdigest()[:24]
    with engine().begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        conn.execute(text(
            "CREATE TABLE IF NOT EXISTS knowledge_vectors (revision TEXT, id TEXT, "
            "embedding VECTOR(384) NOT NULL, PRIMARY KEY(revision,id))"
        ))
        count = conn.execute(text("SELECT count(*) FROM knowledge_vectors WHERE revision=:rev"), {"rev": revision}).scalar_one()
        if count != len(corpus):
            conn.execute(text(
                "INSERT INTO knowledge_vectors(revision,id,embedding) VALUES (:rev,:id,CAST(:embedding AS vector)) "
                "ON CONFLICT(revision,id) DO NOTHING"
            ), [{"rev": revision, "id": doc["id"], "embedding": json.dumps(vector)} for doc, vector in zip(corpus, vectors)])
        return dict(conn.execute(text(
            "SELECT id, COALESCE(1 - (embedding <=> CAST(:query AS vector)), 0) AS cosine "
            "FROM knowledge_vectors WHERE revision=:rev"
        ), {"rev": revision, "query": json.dumps(query)}).all())

