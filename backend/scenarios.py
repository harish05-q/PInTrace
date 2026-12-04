"""Synthetic payment fixture definitions and observable service telemetry."""
from datetime import datetime, timedelta, timezone
from random import Random
from uuid import uuid4

# These wire values are shared with R.AI's PaymentMethod and PaymentStatus.
METHODS = ("card", "upi", "netbanking", "wallet")
SERVICES = ("Checkout", "Payment API", "Gateway", "Issuer", "Webhook", "Order DB")
FLOW = (
    ("Checkout", "checkout.started", "Payment initiated"),
    ("Payment API", "request.accepted", "Payment request accepted"),
    ("Gateway", "gateway.connected", "Gateway connection established"),
    ("Issuer", "issuer.approved", "Issuer authorized the payment"),
    ("Gateway", "capture.confirmed", "Provider confirmed capture"),
    ("Webhook", "webhook.delivered", "Capture callback delivered"),
    ("Order DB", "order.committed", "Order marked paid"),
)
# key, operator label, category, index in the service flow, diagnostic event,
# observable message, suggested next step.
SCENARIOS = (
    ("auth", "Expired API credential", "Request", 1, "auth.expired", "Credential expiry rejected the payment request", "Check credential expiry and rotate the test credential."),
    ("validation", "Invalid amount precision", "Request", 1, "amount.scale", "Amount precision exceeds the currency scale", "Validate minor units and currency precision at checkout."),
    ("timeout", "Gateway response timeout", "Gateway", 2, "response.deadline", "Gateway client exceeded its response deadline", "Check provider status and reconcile the payment before any retry."),
    ("gateway", "Gateway upstream unavailable", "Gateway", 2, "proxy.unavailable", "Gateway proxy returned 503 from its upstream pool", "Inspect provider availability and circuit breaker status."),
    ("network", "Provider DNS resolution failed", "Gateway", 2, "dns.lookup", "Resolver could not resolve the provider hostname", "Check DNS resolution and provider endpoint configuration."),
    ("rate", "Gateway rate limit exceeded", "Gateway", 2, "quota.exceeded", "Provider returned 429 with a Retry-After header", "Check per-merchant quota and honor Retry-After."),
    ("issuer", "Issuer declined for insufficient funds", "Issuer", 3, "issuer.balance", "Issuer response indicated insufficient funds", "Ask the customer to choose another payment method."),
    ("idempotency", "Conflicting idempotency key", "Gateway", 4, "key.conflict", "Idempotency key already exists with a different request fingerprint", "Compare request fingerprints and reconcile the existing payment."),
    ("webhook", "Webhook delivery exhausted", "Callback", 5, "delivery.exhausted", "Callback retries exhausted without a delivery acknowledgement", "Inspect callback endpoint health and replay after reconciliation."),
    ("signature", "Webhook signature rejected", "Callback", 5, "signature.invalid", "Callback receiver rejected the payload signature", "Compare active signing key and verify the raw request body."),
    ("database", "Order database write failed", "Persistence", 6, "db.rollback", "Order state write was rolled back after provider capture", "Check database errors, then retry idempotent order reconciliation."),
    ("pool", "Order database connection pool exhausted", "Persistence", 6, "pool.exhausted", "Order service timed out waiting for a database connection", "Inspect connection saturation and transaction duration before reconciliation."),
)
CATALOG = {s[0]: s for s in SCENARIOS}
FAULTS = {s[4] for s in SCENARIOS}
SYMPTOMS = {
    "Request": ("request.rejected", "Payment request rejected"),
    "Gateway": ("provider.unconfirmed", "Gateway payment outcome unconfirmed"),
    "Issuer": ("authorization.denied", "Authorization declined"),
    "Callback": ("callback.pending", "Capture confirmed; callback processing pending"),
    "Persistence": ("order.pending", "Capture confirmed; order still pending"),
}


def simulate(scenario, profile="standard", *, seed=None, amount=None, method=None, now=None):
    rng = Random(seed)
    trace = uuid4().hex[:12] if seed is None else f"{rng.getrandbits(48):012x}"
    tx = f"txn-{trace}"
    base = now or datetime.now(timezone.utc)
    amount = amount if amount is not None else rng.randrange(399, 8999) * 100
    method = method or rng.choice(METHODS)
    fault = CATALOG.get(scenario)
    events = []
    participants = list(range(fault[3] if fault else len(FLOW)))
    elapsed = 0

    def emit(service, code, message, severity="INFO", *, linked=True):
        nonlocal elapsed
        elapsed += rng.randrange(24, 180)
        event = {
            "id": f"{trace[:6]}-{len(events) + 1:02d}", "tx": tx if linked else "txn-other",
            "trace": f"tr-{trace}" if linked else "tr-other",
            "request": f"req-{trace}" if linked else "req-other",
            "time": (base + timedelta(milliseconds=elapsed)).isoformat(timespec="milliseconds"),
            "ms": elapsed, "service": service, "code": code, "message": message,
            "severity": severity, "parent": next((x["id"] for x in reversed(events) if x["tx"] == tx), None) if linked else None,
        }
        events.append(event)

    for index in participants:
        if profile == "transient" and index == 2:
            emit("Gateway", "response.deadline", "Initial provider request exceeded its deadline", "WARN")
            emit("Payment API", "retry.started", "A second provider request was issued", "WARN")
        if profile == "noisy" and index % 2 == 0:
            emit("Gateway", "proxy.unavailable", "Unrelated proxy upstream returned 503", "ERROR", linked=False)
            emit("Payment API", "queue.delay", "Worker lag above rolling median", "WARN")
        emit(*FLOW[index])
    if fault:
        _, _, category, index, code, message, _ = fault
        if profile != "incomplete":
            if seed is not None and rng.random() < 0.30:
                message = "Service operation failed; consult the structured response code"
            emit(FLOW[index][0], code, message, "ERROR")
        emit(FLOW[index][0], *SYMPTOMS[category], "ERROR")
    if profile != "standard":
        rng.shuffle(events)
    return {
        "transaction": tx, "trace": f"tr-{trace}", "request": f"req-{trace}", "created": base.isoformat(),
        "amount": amount, "method": method, "currency": "INR", "events": events,
        "status": "pending" if fault and fault[3] >= 5 else "failed" if fault else "succeeded",
    }


def reconstruct(case):
    """Use both transaction and trace scope, with request identity as a fallback."""
    unique = {}
    for event in case["events"]:
        same_scope = event["trace"] == case["trace"] and event["tx"] == case["transaction"]
        fallback = not event["trace"] and event["tx"] == case["transaction"] and event["request"] == case["request"]
        if same_scope or fallback:
            unique.setdefault(event["id"], event)
    timeline = sorted(unique.values(), key=lambda event: (event["time"], event["ms"], event["id"]))
    seen = set()
    edges = []
    gaps = []
    for event in timeline:
        if event["parent"]:
            if event["parent"] in seen:
                edges.append({"source": event["parent"], "target": event["id"]})
            else:
                gaps.append(event["id"])
        seen.add(event["id"])
    return timeline, edges, gaps


def detect(case):
    timeline, _, _ = reconstruct(case)
    errors = [event for event in timeline if event["severity"] == "ERROR"]
    if not errors:
        return None
    symptom = errors[-1]
    category = next((key for key, value in SYMPTOMS.items() if value[0] == symptom["code"]), "Other")
    return {
        "id": "INC-" + case["trace"][3:11].upper(), "title": symptom["message"], "category": category,
        "service": symptom["service"], "severity": "High" if category in {"Callback", "Persistence"} else "Medium",
        "trigger": symptom["id"],
    }

