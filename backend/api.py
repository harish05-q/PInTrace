"""HTTP routes for simulation, investigation state and research artifacts."""
import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Lock

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import Literal

from .investigation import STAGES, investigate, triage
from .scenarios import CATALOG, METHODS, SCENARIOS, detect, simulate
from .store import ROOT, Store

PROFILES = ("standard", "noisy", "incomplete", "transient")
RESEARCH = Path(os.getenv("PINTRACE_RESEARCH", ROOT / "research" / "results"))
lock = Lock()


class Simulation(BaseModel):
    scenario: str
    profile: Literal["standard", "noisy", "incomplete", "transient"] = "standard"
    amount: int = Field(default=249900, ge=100, le=100000000)
    method: Literal["card", "upi", "netbanking", "wallet"] = "upi"


def execute(store, record, mode, embedding):
    state = record["investigation"]

    def progress(index, status, duration, summary):
        state["stages"][index].update(status=status, duration=duration, summary=summary)
        store.put(record)

    try:
        state["report"] = investigate(record, mode=mode, embedding=embedding, progress=progress)
        state["status"] = state["report"]["status"]
    except Exception:
        import logging
        logging.getLogger(__name__).exception("Investigation failed for %s", record["transaction"])
        state["status"] = "error"
        state["error"] = "Investigation failed. Verify the configured model and embedding service, then retry."
        for step in state["stages"]:
            if step["status"] == "running":
                step["status"] = "error"
    store.put(record)


def new_state():
    return {"status": "queued", "stages": [{"name": name, "status": "pending"} for name in STAGES]}


def record_case(case):
    return {**case, "incident": detect(case), "investigation": None}


def seed_store(store):
    today = datetime.now(timezone.utc)
    scenarios = ["auth", "timeout", "issuer", "success", "webhook", "rate", "pool", "success",
                 "timeout", "gateway", "issuer", "success", "signature", "network", "database"]
    day_offsets = [6, 6, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1, 0, 0]
    for i, (scenario, day) in enumerate(zip(scenarios, day_offsets)):
        profile = "transient" if scenario == "database" else "incomplete" if scenario == "pool" else "standard"
        record = record_case(simulate(scenario, profile, seed=1900 + i, now=today - timedelta(days=day, minutes=i)))
        if record["incident"]:
            record["investigation"] = new_state()
            execute(store, record, "offline", "concept")
        else:
            store.put(record)


def create_app(path=None, seed=True):
    mode = os.getenv("PINTRACE_MODE", "offline")
    embedding = os.getenv("PINTRACE_EMBEDDING", "concept")
    if mode not in ("offline", "groq") or embedding not in ("concept", "sentence"):
        raise ValueError("Invalid PInTrace profile configuration")

    @asynccontextmanager
    async def lifespan(app):
        store = Store(path, os.getenv("DATABASE_URL") if path is None else None)
        app.state.store = store
        previous = store.list()
        if not previous and seed:
            seed_store(store)
        for record in previous:
            state = record["investigation"]
            if state and state["status"] == "queued":
                state.update(status="error", error="The service restarted during this run. Retry the investigation.")
                for step in state["stages"]:
                    if step["status"] == "running":
                        step["status"] = "error"
                store.put(record)
        yield

    app = FastAPI(title="PInTrace", version="1.0.0", lifespan=lifespan)

    def store():
        return app.state.store

    @app.get("/api/health")
    def health():
        return {"status": "ok", "mode": mode, "embedding": embedding}

    @app.get("/api/scenarios")
    def scenarios():
        return {"scenarios": [{"key": row[0], "label": row[1], "category": row[2]} for row in SCENARIOS],
                "methods": METHODS, "profiles": PROFILES}

    @app.post("/api/simulate", status_code=201)
    def simulation(body: Simulation):
        if body.scenario != "success" and body.scenario not in CATALOG:
            raise HTTPException(422, "Unknown payment scenario")
        case = record_case(simulate(body.scenario, body.profile, amount=body.amount, method=body.method))
        store().put(case)
        return {**case, "traceView": triage(case)}

    @app.get("/api/cases")
    def cases():
        return [{k: v for k, v in case.items() if k not in {"events", "investigation"}} |
                {"investigationStatus": (case["investigation"] or {}).get("status", "uninvestigated"),
                 "reportTitle": ((case["investigation"] or {}).get("report") or {}).get("title")}
                for case in store().list()]

    @app.get("/api/cases/{transaction}")
    def case_detail(transaction: str):
        case = store().get(transaction)
        if not case:
            raise HTTPException(404, "Transaction not found")
        return {**case, "traceView": triage(case)}

    @app.post("/api/cases/{transaction}/investigate", status_code=202)
    def start(transaction: str, tasks: BackgroundTasks):
        with lock:
            case = store().get(transaction)
            if not case or not case["incident"]:
                raise HTTPException(404, "Detected incident not found")
            previous = case["investigation"] or {}
            if previous.get("status") == "queued":
                return previous
            case["investigation"] = new_state()
            store().put(case)
            tasks.add_task(execute, store(), case, mode, embedding)
            return case["investigation"]

    @app.get("/api/research")
    def research():
        path = RESEARCH / "benchmark.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None

    @app.get("/api/research/export/{format}")
    def export(format: Literal["csv", "json"]):
        path = RESEARCH / f"benchmark.{format}"
        if not path.is_file():
            raise HTTPException(404, "No benchmark has been run")
        return FileResponse(path, filename=path.name)

    return app


app = create_app()

