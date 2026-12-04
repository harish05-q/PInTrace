# Research methodology

**Question.** Does transaction correlation plus evidence verification improve diagnostic accuracy and grounding compared with direct diagnosis and conventional vector RAG?

## Reproduce the experiment

```powershell
python -m research.benchmark --seed 42 --per-class 20 --mode offline --embedding concept
python -m research.benchmark --seed 42 --per-class 20 --mode offline --embedding sentence --out research/results/sentence
python -m research.benchmark --seed 42 --per-class 20 --mode groq --embedding sentence --out research/groq-evaluation
```

Install the optional model dependencies and configure the Groq key and model in `.env` for the third command. Set `PINTRACE_RESEARCH` to an alternative results directory when starting the API to display that run. Groq benchmarking uses one completion per incident per arm, up to 960 completion calls in the default run. The script writes results when the full run completes. Network, quota or model errors stop the experiment with an exception.

For a local LLM comparison, use a running Ollama service with the Gemma 3 1B model available. This profile keeps inference local and applies the same structured-output and generation settings to all arms.

```powershell
python -m research.benchmark --seed 42 --per-class 1 --mode ollama --embedding concept --out research/results/ollama-pilot
```

The 12-case pilot covers standard telemetry only. Use the default of 20 per class to evaluate all four telemetry profiles with the local LLM. Set PINTRACE_OLLAMA_URL and PINTRACE_OLLAMA_MODEL to change the local service and model.

## Dataset and controls

The seed creates 240 fixture incidents, 20 per root cause. Each class contributes five standard, five noisy, five incomplete and five transient telemetry profiles. Events can use terse diagnostic messages, and noisy cases include shuffled events and unrelated errors. Transient cases can contain a recovered upstream warning before a different failure. Incomplete cases omit the cause-specific error while retaining the detected symptom.

Each arm receives the same original case. Root labels remain in the evaluation harness and are joined after prediction. No held-out fixture transactions are in the retrieval corpus. Runbooks encode general diagnostic signals, including the event taxonomy used by the simulator. All arms share the same candidate model within a run. Direct diagnosis uses raw telemetry, conventional RAG adds vector-ranked knowledge, and PInTrace uses scoped reconstruction, hybrid retrieval and verification. The ablation uses the PInTrace trace and retrieval output with the verification stage removed. Arm order rotates by case. Encoder and corpus vectors are warmed before measurement.

## Metrics

- Top-1 counts correct issued diagnoses over all fixtures. Abstentions count as misses.
- Top-3 checks the three highest-ranked causes, including the exploratory list when PInTrace abstains.
- Macro F1 averages class F1 across the 12 injected causes.
- Evidence validity checks cited IDs for trace identity and relevance to the predicted cause under one shared rubric. Evidence coverage counts issued diagnoses with at least one valid citation. Unsupported rate counts issued diagnoses without one.
- Latency is wall-clock diagnosis time per arm. The report shows median and P95. Exports include predictions, citations and per-case latency. JSON also includes fixture inputs.

## Interpretation

The offline results measure the heuristic candidate model and evidence pipeline on controlled synthetic telemetry. A hand-authored verifier uses the same event vocabulary as the simulator. High coverage on issued diagnoses therefore shows conformance to the evidence rubric in this environment. It does not validate generalization to novel providers or establish improvements over an LLM. The incomplete split is deliberately missing the strongest signal, so always guessing could improve reported Top-1 on some incomplete fixtures while increasing unsupported diagnosis. Report abstention alongside accuracy. Validate a future experiment on independently designed events and causes, provider variants and external labels before making general claims.


## Recorded offline results

Both runs used 240 paired fixtures and the deterministic offline candidate model.

| Approach | Concept Top-1 | Concept Top-3 | MiniLM Top-1 | MiniLM Top-3 |
| --- | ---: | ---: | ---: | ---: |
| Direct diagnosis | 58.75% | 81.25% | 58.75% | 81.25% |
| Conventional RAG | 58.75% | 91.25% | 56.25% | 95.42% |
| PInTrace | 75.00% | 93.75% | 75.00% | 95.83% |
| Without verification | 69.17% | 92.50% | 70.83% | 95.83% |

In both runs, PInTrace verified 180 cases, withheld all 60 incomplete diagnoses and had no unsupported issued diagnoses under the benchmark rubric. The PInTrace Macro F1 was 0.8571 in both runs. The primary Research Lab export uses the concept profile. The MiniLM CSV and JSON are under research/results/sentence.

## Local LLM pilot

Gemma 3 1B completed all four arms on 12 standard traces, one per fault. PInTrace, conventional RAG and the ablation each got 3/12 correct. Direct diagnosis got 1/12. PInTrace issued three diagnoses with valid evidence and abstained nine times. The other three arms issued a diagnosis for every fixture. The pilot suggests that verification can reduce unsupported diagnoses even when candidate generation limits accuracy. The standard-only sample is too small to establish an accuracy improvement. A full-size LLM run remains open. Exports are in research/results/ollama-pilot.