from fastapi.testclient import TestClient
import pytest

from backend.api import create_app
from backend.investigation import investigate, verify
from backend.knowledge import retrieve
from backend.scenarios import SCENARIOS, detect, reconstruct, simulate


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_every_fault_is_detected_and_verified(scenario):
    case = simulate(scenario[0], seed=100)
    assert detect(case)["category"] == scenario[2]
    result = investigate(case)
    assert result["cause"] == scenario[0]
    assert all(id in {event["id"] for event in result["trace"]["timeline"]} for id in result["evidence"])


def test_correlation_orders_and_deduplicates():
    case = simulate("database", "noisy", seed=102)
    case["events"] += [case["events"][0]]
    timeline, edges, gaps = reconstruct(case)
    assert len(timeline) < len(case["events"])
    assert sorted(e["ms"] for e in timeline) == [e["ms"] for e in timeline]
    assert all(e["tx"] == case["transaction"] for e in timeline)
    assert len(edges) == len(timeline) - 1
    assert not gaps


def test_correlation_reports_a_missing_parent():
    case = simulate("database", seed=102)
    lost = case["events"].pop(2)
    timeline, edges, gaps = reconstruct(case)
    assert gaps == [next(e["id"] for e in timeline if e["parent"] == lost["id"])]
    assert lost["id"] not in [e["source"] for e in edges]


def test_verifier_rejects_fabricated_and_cross_trace_references():
    case = simulate("database", "noisy", seed=103)
    candidate = {"cause": "gateway", "refs": ["fabricated", next(e["id"] for e in case["events"] if e["tx"] == "txn-other")]}
    ranked, winner = verify([candidate], reconstruct(case)[0], [])
    assert winner is None
    assert all(ref["id"] not in candidate["refs"] for ref in ranked[0]["evidence"])
    assert any(ref["relation"] == "contradiction" for ref in ranked[0]["evidence"])


def test_verifier_rejects_a_transient_warning_and_exposes_contradiction():
    report = investigate(simulate("database", "transient", seed=104))
    assert report["cause"] == "database"
    timeout = next(h for h in report["hypotheses"] if h["cause"] == "timeout")
    assert timeout["score"] < 0
    assert any(e["relation"] == "contradiction" for e in timeout["evidence"])


def test_missing_evidence_abstains_and_runbooks_are_context():
    report = investigate(simulate("webhook", "incomplete", seed=105))
    assert report["status"] == "abstained"
    assert not report["evidence"]
    assert any(d["kind"] == "Runbook" for d in report["documents"])
    assert all(e["weight"] == 0 for h in report["hypotheses"] for e in h["evidence"] if e["id"].startswith("RB-"))


def test_progress_reports_actual_stage_transitions():
    progress = []
    report = investigate(simulate("pool", seed=106), progress=lambda *args: progress.append(args))
    assert report["status"] == "verified"
    assert [(i, s) for i, s, *_ in progress] == [(i, s) for i in range(4) for s in ("running", "complete")]
    assert all(duration is None or duration >= 0 for _, _, duration, _ in progress)


def test_hybrid_retrieves_multiple_document_types():
    case = simulate("database", seed=107)
    docs = retrieve(reconstruct(case)[0])
    assert docs[0]["cause"] == "database"
    assert len({d["kind"] for d in docs}) >= 2


def test_full_workflow_persists_across_restart(tmp_path):
    path = tmp_path / "demo.db"
    with TestClient(create_app(path, seed=False)) as client:
        ok = client.post("/api/simulate", json={"scenario": "success"})
        assert ok.json()["incident"] is None
        assert client.post("/api/simulate", json={"scenario": "invalid"}).status_code == 422
        assert client.post("/api/simulate", json={"scenario": "database", "amount": -1}).status_code == 422
        case = client.post("/api/simulate", json={"scenario": "database", "profile": "transient"}).json()
        route = "/api/cases/" + case["transaction"]
        assert client.post(route + "/investigate").status_code == 202
        assert client.get(route).json()["investigation"]["report"]["cause"] == "database"
    with TestClient(create_app(path, seed=False)) as client:
        saved = client.get(route).json()
        assert saved["investigation"]["status"] == "verified"
        assert len(saved["investigation"]["report"]["hypotheses"]) >= 3
        assert len(client.get("/api/cases").json()) == 2

