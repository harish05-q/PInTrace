import json

import httpx

from backend.investigation import groq_candidates
from backend.scenarios import reconstruct, simulate


def test_groq_candidate_contract(monkeypatch):
    """Validate the provider request and untrusted structured response without a key."""
    monkeypatch.setenv("GROQ_API_KEY", "mock-token")
    monkeypatch.setenv("GROQ_MODEL", "mock-model")
    events, _, _ = reconstruct(simulate("database", seed=314))
    payloads = []
    client = httpx.Client

    def reply(request):
        payloads.append(json.loads(request.content))
        candidates = [
            {"cause": "unknown", "refs": []},
            {"cause": "database", "refs": [events[-2]["id"], None]},
            {"cause": "database", "refs": ["duplicate"]},
            {"cause": "pool"},
        ]
        return httpx.Response(200, json={"choices": [
            {"message": {"content": json.dumps({"candidates": candidates})}},
        ]})

    monkeypatch.setattr(httpx, "Client", lambda **options: client(transport=httpx.MockTransport(reply), **options))
    assert groq_candidates(events, []) == [
        {"cause": "database", "refs": [events[-2]["id"]]},
        {"cause": "pool", "refs": []},
    ]
    sent = payloads[0]
    assert sent["model"] == "mock-model" and sent["temperature"] == 0
    context = json.loads(sent["messages"][1]["content"])
    assert set(context) == {"allowed_causes", "events", "references"}
    assert context["events"] == events

