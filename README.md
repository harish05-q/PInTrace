# PInTrace

PInTrace investigates synthetic payment failures across checkout, payment API, gateway, issuer, webhook and order persistence. It reconstructs traces, proposes competing hypotheses and issues a probable RCA only when the trace supports it. The workspace includes Operations Overview, Simulation Lab, Investigations and Research Lab.

## Run on Windows

From the PInTrace project root, install Node.js 22+ and Python 3.12, then run:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd ci
```

Start the API in one PowerShell window:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.api:app --host 127.0.0.1 --port 8000
```

Start the web app in a second PowerShell window from the same directory:

```powershell
npm.cmd run dev
```

Open [PInTrace](http://127.0.0.1:3000). The API reference is at [FastAPI docs](http://127.0.0.1:8000/docs). On macOS/Linux use `python3`, `.venv/bin/python` and `npm` in place of the Windows commands. On the development machine, Python is available at `C:\Program Files\Python312\python.exe`.

After dependency installation, the default profile requires no internet, model assets or credentials. It uses SQLite, local concept vectors and a deterministic candidate model. Demo incidents are seeded on the first startup, including a verified order write failure and an abstained investigation. The dashboard computes all counts from persisted records.

## Docker

```powershell
docker compose up --build
```

This uses PostgreSQL and pgvector, with the API routed through the web container. The workspace is bound to local port 3000 and PostgreSQL is available only within the Compose network. Run `docker compose down` to stop the stack. Keep the named database volume to preserve incidents.

## Optional Groq and sentence embeddings

Copy `.env.example` to `.env`. Set `PINTRACE_MODE=groq`, `GROQ_API_KEY` and a supported `GROQ_MODEL` with JSON response mode. Launch the local backend with `--env-file .env`. Model errors surface in the investigation workspace. New runs use the configured model, while the seeded demonstrations use the offline profile.

For MiniLM, install `backend/requirements-model.txt` and set `PINTRACE_EMBEDDING=sentence`. The first run needs cached model files or access to Hugging Face. For Compose, set `WITH_SENTENCE_TRANSFORMERS=1` before building. Both embedding choices are supported by pgvector. Use one API worker for this demo.

## Demonstrate

1. Open Simulation Lab. Use **Order database write failed** with **Transient** telemetry and select **Run simulation**.
2. Open the detected incident and select **Run investigation**. Inspect all four agent stages and the ranked hypotheses. Expand the gateway timeout alternative to see the successful continuation that contradicts it.
3. Open an evidence ID from the RCA to inspect the original event. Use a runbook or historical result to view retrieved context.
4. Repeat with **Incomplete** telemetry. The system detects the incident and withholds the diagnosis when the cause-specific error is absent.
5. In Research Lab, filter the predictions by approach and fault, inspect linked fixture telemetry, and download the CSV or JSON export.

## Verify

```powershell
.\.venv\Scripts\python.exe -m pip install pytest
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run start
npm.cmd run test:e2e
```

Run the browser suite with the API and web server already listening and a Chromium browser installed. Set `CHROME_PATH` to override the detected executable. The suite creates synthetic transactions and writes screenshots to `docs/screenshots`. Run the production server after stopping the development server.

- [Architecture and R.AI provenance](docs/architecture.md)
- [Benchmark design and limitations](docs/research.md)
- [Recorded benchmark JSON](research/results/benchmark.json)
- [Recorded benchmark CSV](research/results/benchmark.csv)

- [Verification and screenshots](docs/verification.md)
