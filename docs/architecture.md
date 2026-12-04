# Architecture

```mermaid
flowchart TD
    W[Next.js workspace] --> A[FastAPI]
    A --> S[Payment simulator and detector]
    S --> P[(Incident records)]
    A --> T[Triage and trace agent]
    T --> R[Knowledge retrieval agent]
    R --> H[Hypothesis generation agent]
    H --> V[Evidence verification and resolution agent]
    R --> K[(Reference corpus and vectors)]
    V --> P
    A --> P
```

## Processing and storage

The simulator emits service events carrying transaction, request, trace, parent event and timestamp identifiers. The detector opens an incident from scoped error telemetry. The case passed to diagnosis contains telemetry and user-facing payment state. The failure selector and fixture ground truth never enter that payload.

The trace agent filters out foreign transaction records, deduplicates by event ID, orders by UTC timestamp and reports unavailable parent events. The retrieval agent combines vector cosine similarity, BM25 and a service match. Knowledge references include runbooks, independently authored historical examples and troubleshooting guidance. The offline profile ranks concept and subword vectors in memory. PostgreSQL saves embeddings by corpus revision and calculates vector similarity with pgvector. Sentence-Transformer MiniLM is an optional 384-dimensional encoder for both profiles.

The hypothesis agent emits a bounded set of allowed causes. Its model is either the offline heuristic or a Groq completion configured with temperature zero. The verifier reconstructs each candidate's evidence from current trace events and inspected knowledge documents. It assigns +5 to a cause-specific error, +1 to a preceding milestone that establishes the stage, −6 to a later successful continuation, and zero to knowledge and warnings. An accepted cause requires a primary error, at least five points, and a two-point margin. Points are an auditable rubric, not probabilities. Recommendations are read-only operator actions.

The API persists case records and stages in SQLite or PostgreSQL. FastAPI background execution updates stages as each task starts or finishes. A browser poll shows those states and measured per-stage durations. Fast offline runs can complete between polls. After a process restart an unfinished run is marked retryable. The local API uses one process to serialize claims for a given transaction. The report embeds its reconstructed trace, knowledge references, evidence and ranked alternatives.

## R.AI provenance

Reviewed the PInTrace academic specification and these R.AI files before implementing:

| R.AI reference | Reuse in PInTrace |
| --- | --- |
| [Domain enums](https://github.com/harish05-q/rai/blob/main/apps/api/app/models/enums.py) | Adapted payment-method and payment-status wire values for interoperability. |
| [Synthetic generator](https://github.com/harish05-q/rai/blob/main/scripts/generate_data.py) | Adopted deterministic, seedable synthetic fixtures. PInTrace generates cross-service telemetry and injected causal failures. |
| [API client](https://github.com/harish05-q/rai/blob/main/apps/web/src/lib/api-client.ts) | Adopted a centralized typed API client. PInTrace uses its own case and report contracts. |
| [Recovery intelligence](https://github.com/harish05-q/rai/blob/main/docs/recovery-intelligence.md) | Adopted the separation of proposal and deterministic checks. The verifier uses event scope, contradictions and abstention. |

PInTrace is independent. Its new contributions are transaction correlation, hybrid search over incident knowledge, a four-stage RCA pipeline, event-level evidence checking, and a reproducible paired evaluation workflow.

## Scope

The case-store format and single API worker are sized for a local demo. The UI polls during investigations. The inspector exposes source events and retrieval references, and benchmarks export CSV and JSON. Real payment connectivity, execution of remediation actions, user accounts, external log ingestion, concurrent multi-worker scheduling and automated production incident escalation are outside this capstone build.
