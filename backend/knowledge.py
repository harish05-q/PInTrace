"""Independent reference corpus; no benchmark incidents or labels are ingested."""
import math
import os
import re
import zlib
from collections import Counter
from functools import lru_cache

from .scenarios import SCENARIOS

HISTORICAL = (
    ("auth", "Access rejected following a routine credential rollout", "An API key reached its expiry before the rollout completed. Checkout continued sending the previous key."),
    ("timeout", "Provider accepted a request after the client deadline", "The gateway call exceeded its client timeout. Provider reconciliation later found the original capture."),
    ("webhook", "Provider captured funds while merchant callbacks stalled", "A callback queue retried without an acknowledgement until the delivery budget expired."),
    ("database", "Captured payment left an order pending", "Callback delivery was acknowledged, but a datastore transaction rolled back when writing the paid order state."),
    ("pool", "Order updates stalled during connection saturation", "The webhook receiver accepted capture notifications while workers waited to acquire database connections."),
    ("gateway", "Upstream proxy returned 503 during maintenance", "Requests reached the proxy, which had no healthy upstream servers for new payments."),
    ("network", "Gateway hostname failed to resolve", "A DNS resolver change prevented clients from locating the upstream payment provider."),
)
DOCS = (
    ("DOC-01", "Troubleshooting", "Payment API", None, "Reading payment telemetry",
     "The provider capture, callback acknowledgement and merchant order commit are separate milestones. A capture alone does not imply the order write succeeded."),
    ("DOC-02", "Troubleshooting", "Gateway", None, "Provider transport and retry outcomes",
     "A timeout, DNS failure, HTTP 429 and HTTP 503 represent different fault modes. An approved authorization on a later attempt contradicts an unresolved transport failure."),
    ("DOC-03", "Troubleshooting", "Webhook", None, "Callback delivery semantics",
     "A missing delivery acknowledgement and an invalid signature both produce an incomplete callback. Inspect whether the receiver rejected a request or delivery exhausted retries."),
    ("DOC-04", "Troubleshooting", "Order DB", None, "Order persistence signals",
     "Pool acquisition can fail before a write starts. A rollback indicates the transaction started and did not commit. Both may leave the merchant order pending."),
)
SERVICE = ("Checkout", "Payment API", "Gateway", "Issuer", "Gateway", "Webhook", "Order DB")
CORPUS = [
    {"id": f"RB-{i:02d}", "kind": "Runbook", "service": SERVICE[row[3]], "cause": row[0],
     "title": row[1], "text": f"Diagnostic signal {row[4]}: {row[5]}. {row[6]}"}
    for i, row in enumerate(SCENARIOS, 1)
] + [
    {"id": f"HIST-{i:02d}", "kind": "Historical incident", "service": next(SERVICE[r[3]] for r in SCENARIOS if r[0] == cause),
     "cause": cause, "title": title, "text": body}
    for i, (cause, title, body) in enumerate(HISTORICAL, 1)
] + [dict(zip(("id", "kind", "service", "cause", "title", "text"), row)) for row in DOCS]


def tokens(text):
    return re.findall(r"[a-z0-9]+", text.lower())


SYNONYMS = {
    "gateway": "provider", "callback": "webhook", "datastore": "db", "database": "db",
    "deadline": "timeout", "expired": "expiry", "resolved": "resolve", "resolver": "resolve",
    "insufficient": "balance", "acknowledged": "acknowledgement", "capture": "captured",
    "precision": "scale", "throttled": "quota", "saturation": "exhausted",
}
VECTOR_SIZE = 384


def embed(text):
    """Deterministic hashed concept/subword vector for the credential-free profile."""
    vector = [0.0] * VECTOR_SIZE
    terms = [SYNONYMS.get(t, t) for t in tokens(text)]
    for term in terms:
        grams = [term] + [term[i:i + 3] for i in range(len(term) - 2)]
        for i, gram in enumerate(grams):
            hashed = zlib.crc32(gram.encode())
            vector[hashed % VECTOR_SIZE] += (1 if hashed & 1 else -1) * (1 if i == 0 else 0.18)
    norm = math.sqrt(sum(x * x for x in vector)) or 1
    return [x / norm for x in vector]


def doc_text(doc):
    return f"{doc['title']} {doc['service']} {doc['text']}"


WORDS = [Counter(tokens(doc_text(d))) for d in CORPUS]
DF = Counter(word for counts in WORDS for word in counts)
AVG = sum(sum(c.values()) for c in WORDS) / len(WORDS)


@lru_cache(maxsize=2)
def encoder(mode):
    if mode == "sentence":
        from sentence_transformers import SentenceTransformer
        model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", revision="c9745ed1d9f207416be6d2e6f8de32d1f16199bf")
        return lambda text: model.encode(text, normalize_embeddings=True).tolist()
    return embed


@lru_cache(maxsize=2)
def vectors(mode):
    return [encoder(mode)(doc_text(doc)) for doc in CORPUS]


def retrieve(timeline, *, hybrid=True, mode="concept", limit=6):
    important = [event for event in timeline if event["severity"] != "INFO"] or timeline
    query = " ".join(f"{e['service']} {e['code']} {e['message']}" for e in important)
    search = set(tokens(query))
    vector = encoder(mode)(query)
    cosine_scores = None
    if os.getenv("DATABASE_URL"):
        from .vector_store import rank_vectors
        cosine_scores = rank_vectors(CORPUS, vectors(mode), vector, mode)
    ranks = []
    for doc, counts, doc_vector in zip(CORPUS, WORDS, vectors(mode)):
        cosine = cosine_scores[doc["id"]] if cosine_scores is not None else sum(a * b for a, b in zip(vector, doc_vector))
        bm25 = 0.0
        for term in search & counts.keys():
            freq = counts[term]
            inverse = math.log(1 + (len(CORPUS) - DF[term] + 0.5) / (DF[term] + 0.5))
            bm25 += inverse * (freq * 2.2) / (freq + 1.2 * (0.25 + 0.75 * sum(counts.values()) / AVG))
        service_match = any(e["service"] == doc["service"] for e in important)
        score = 0.56 * cosine + 0.36 * (bm25 / (5 + bm25)) + 0.08 * service_match if hybrid else cosine
        ranks.append({**doc, "score": round(score, 4)})
    return sorted(ranks, key=lambda d: (-d["score"], d["id"]))[:limit]

