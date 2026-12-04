# PInTrace

**Payment incident investigation with evidence-backed root cause analysis.**

A payment can succeed at the gateway while the merchant order stays pending. PInTrace lets you simulate that failure, reconstruct the transaction across services, and inspect the events that support the diagnosis.
</br>
</br>
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-Web-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose_v2-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
</br>
</br>
[Open PInTrace](https://p-in-trace.vercel.app/) · [Try the demo](#try-the-demo) · [Run locally](#run-locally) · [Research results](#research-results) · [Architecture](#architecture)

[![Animated trace showing a payment capture and webhook delivery followed by a database rollback and verified root cause](docs/payment-incident-replay.svg)](https://p-in-trace.vercel.app/workspace/simulate)

Select the trace to open the live Simulation Lab.

## Try the demo

| Step | What to do | What to look for |
| --- | --- | --- |
| 1 | In **Simulation Lab**, select **Order database write failed** and **Transient** telemetry. Run the simulation. | A detected incident and a transaction flow from checkout to order persistence. |
| 2 | Open the incident and run the investigation. | A probable root cause, an event timeline, and ranked alternatives. |
| 3 | Select an evidence reference and expand the gateway-timeout hypothesis. | The original order-write event and the successful upstream continuation that contradicts a persistent gateway failure. |
| 4 | Repeat with **Incomplete** telemetry. | An abstained RCA because the decisive event is missing. |
| 5 | Open **Research Lab**. | Approach comparisons, case-level predictions, and CSV and JSON exports. |

<details>
<summary>Explore the workspace and screenshots</summary>

| Page | What it shows |
| --- | --- |
| [Investigation report](docs/screenshots/investigation-desktop.png) | Ranked hypotheses, evidence links, and the verified root cause |
| [Operations overview](docs/screenshots/overview-desktop.png) | Incident trends, fault categories, and searchable investigations |
| [Simulation Lab](docs/screenshots/simulation-desktop.png) | 12 fault scenarios, a success path, and four telemetry profiles |
| [Evidence inspector](docs/screenshots/evidence-desktop.png) | The event or knowledge reference behind a hypothesis |
| [Research Lab](docs/screenshots/research-desktop.png) | Accuracy, evidence coverage, latency, and prediction details |
| [Mobile investigation](docs/screenshots/investigation-mobile.png) | The investigation report on a narrow viewport |

</details>

## Run locally

Requires Python 3.12 and Node.js 22 or later. From the repository root, open PowerShell and install dependencies.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd ci
```

Start FastAPI in one terminal and Next.js in a second terminal, both from the repository root.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.api:app --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd run dev
```

[Local app](http://127.0.0.1:3000) · [Local API reference](http://127.0.0.1:8000/docs)

The default profile uses SQLite, local concept vectors, and deterministic candidate generation. It needs no credentials. For the PostgreSQL and pgvector profile, run `docker compose up --build` from the repository root.

<details>
<summary>Optional models and hosted configuration</summary>

- For MiniLM, install `backend/requirements-model.txt` and set `PINTRACE_EMBEDDING=sentence`. The first run requires the model files.
- For Groq, copy `.env.example` to `.env`, set `PINTRACE_MODE=groq`, `GROQ_API_KEY`, and `GROQ_MODEL`, then add `--env-file .env` to the Uvicorn command.
- For Render, use the repository root as the build context and `./backend/Dockerfile` as the Dockerfile path. Set `DATABASE_URL` to the PostgreSQL connection string with the `postgresql+psycopg://` prefix.
- For the hosted demo, Render Free may take about a minute to wake after inactivity.
- For Vercel, set `PINTRACE_API_URL` to the FastAPI service origin. The frontend forwards its `/api` requests to that origin.

</details>

## Architecture

```mermaid
flowchart TD
    A["Synthetic payment events"] --> B["Detect incident"]
    B --> C["Triage and reconstruct trace"]
    C --> D["Retrieve incident knowledge"]
    D --> E["Generate competing hypotheses"]
    E --> F{"Verify against trace"}
    F -->|"Sufficient evidence"| G["Persist RCA and remediation"]
    F -->|"Insufficient evidence"| H["Persist abstention"]
```

The retrieval stage ranks runbooks, historical incidents, and troubleshooting notes. The verifier uses cause-specific events and later outcomes to score each hypothesis. Scores are explained in the UI, and each cited event can be inspected. [Architecture and R.AI provenance](docs/architecture.md)

## Research results

| Approach | Top-1 accuracy | Top-3 accuracy |
| --- | ---: | ---: |
| Direct diagnosis | 58.75% | 81.25% |
| Conventional RAG | 58.75% | 91.25% |
| PInTrace without verification | 69.17% | 92.50% |
| **PInTrace** | **75.00%** | **93.75%** |

This paired benchmark uses **240 synthetic incidents** and a shared deterministic offline candidate ranker. PInTrace correctly diagnosed 180 incidents and abstained on 60 incomplete traces. The separate 12-case Gemma pilot tied conventional RAG on Top-1 accuracy and provides only preliminary evidence about model-backed performance.

[Methodology and limitations](docs/research.md) · [CSV](research/results/benchmark.csv) · [JSON](research/results/benchmark.json)

<details>
<summary>Reproduce results and run checks</summary>

```powershell
.\.venv\Scripts\python.exe -m research.benchmark --seed 42 --per-class 20 --mode offline --embedding concept
.\.venv\Scripts\python.exe -m pip install pytest
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

With the API and web server running, use `npm.cmd run test:e2e` for the Chromium workflow. [Verification notes](docs/verification.md)

</details>
