"""Run paired, reproducible RCA comparisons and export recorded measurements."""
import argparse
import csv
import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean, median
from time import perf_counter

from backend.investigation import PRIOR, investigate, propose
from backend.knowledge import retrieve, vectors
from backend.scenarios import CATALOG, SCENARIOS, simulate

APPROACHES = ("Direct diagnosis", "Conventional RAG", "PInTrace", "Without verification")
PROFILES = ("standard", "noisy", "incomplete", "transient")
FIXED_DATE = datetime(2026, 1, 1, tzinfo=timezone.utc)


def method(name, case, mode, embedding):
    if name == "PInTrace":
        report = investigate(case, mode=mode, embedding=embedding)
        return report["cause"], [h["cause"] for h in report["hypotheses"][:3]], report["evidence"]
    if name == "Without verification":
        candidates = investigate(case, mode=mode, embedding=embedding, verification=False)["candidates"]
    else:
        docs = retrieve(case["events"], hybrid=False, mode=embedding) if name == "Conventional RAG" else []
        candidates = propose(case["events"], docs, mode)
    return candidates[0]["cause"] if candidates else None, [c["cause"] for c in candidates[:3]], candidates[0]["refs"] if candidates else []


def summarize(rows):
    def rate(count, total):
        return round(count / total, 4) if total else None

    f1 = []
    for cause in CATALOG:
        tp = sum(r["expected"] == cause and r["prediction"] == cause for r in rows)
        errors = sum((r["expected"] == cause) != (r["prediction"] == cause) for r in rows)
        f1.append(2 * tp / (2 * tp + errors) if tp else 0)
    predicted = [r for r in rows if r["prediction"]]
    docs = sum(len(r["cited"]) for r in rows)
    groups = defaultdict(list)
    for row in rows:
        groups[row["expected"]].append(row)
    durations = sorted(r["latencyMs"] for r in rows)
    return {
        "n": len(rows), "top1": rate(sum(r["correct"] for r in rows), len(rows)),
        "top3": rate(sum(r["expected"] in r["top3"] for r in rows), len(rows)),
        "macroF1": round(mean(f1), 4),
        "validity": rate(sum(len(r["valid"]) for r in rows), docs),
        "coverage": rate(sum(bool(r["valid"]) for r in predicted), len(predicted)),
        "unsupported": rate(sum(not r["valid"] for r in predicted), len(predicted)),
        "abstained": len(rows) - len(predicted), "latencyMs": round(median(durations), 3),
        "p95Ms": round(durations[int(0.95 * (len(durations) - 1))], 3),
        "byCategory": {cause: rate(sum(r["correct"] for r in group), len(group)) for cause, group in groups.items()},
        "byProfile": {profile: rate(sum(r["correct"] for r in rows if r["profile"] == profile),
                                    sum(r["profile"] == profile for r in rows)) for profile in PROFILES},
    }


def run(seed, per_class, mode, embedding, out):
    vectors(embedding)
    pairs = []
    inputs = {}
    for i, (truth, *_rest) in enumerate(SCENARIOS):
        for j in range(per_class):
            profile = PROFILES[j % len(PROFILES)]
            case = simulate(truth, profile, seed=seed + i * per_class + j, now=FIXED_DATE)
            inputs[case["transaction"]] = case
            pairs.append((case, truth, profile))
    results = []
    for index, (case, truth, profile) in enumerate(pairs):
        offset = index % len(APPROACHES)
        for name in APPROACHES[offset:] + APPROACHES[:offset]:
            started = perf_counter()
            prediction, top3, refs = method(name, case, mode, embedding)
            duration = (perf_counter() - started) * 1000
            by_ref = {e["id"]: e for e in case["events"] if e["tx"] == case["transaction"] and e["trace"] == case["trace"]}
            # Score per-citation relevance independently from model rank or verifier score.
            expected_code = CATALOG[prediction][4] if prediction else None
            valid = [ref for ref in set(refs) if ref in by_ref and
                     by_ref[ref]["severity"] == "ERROR" and by_ref[ref]["code"] == expected_code]
            prior = []
            if valid:
                trigger = min(by_ref[ref]["ms"] for ref in valid)
                prior = [ref for ref in set(refs) if ref in by_ref and
                         by_ref[ref]["code"] == PRIOR[CATALOG[prediction][3]] and by_ref[ref]["ms"] < trigger]
            results.append({"case": case["transaction"], "approach": name, "profile": profile, "expected": truth,
                            "prediction": prediction, "top3": top3, "cited": list(dict.fromkeys(refs)),
                            "valid": sorted(valid + prior), "correct": prediction == truth, "latencyMs": round(duration, 3)})
        if mode != "offline" and (index + 1) % 4 == 0:
            print(f"Completed {index + 1}/{len(pairs)} incidents", flush=True)
    model_name = {
        "groq": os.getenv("GROQ_MODEL"),
        "ollama": os.getenv("PINTRACE_OLLAMA_MODEL", "gemma3:1b"),
        "offline": "Deterministic offline candidate ranker",
    }[mode]
    data = {"seed": seed, "cases": len(pairs), "profile": mode, "embedding": embedding,
            "model": model_name,
            "summary": {name: summarize([r for r in results if r["approach"] == name]) for name in APPROACHES},
            "predictions": results, "inputs": inputs, "labels": {s[0]: s[1] for s in SCENARIOS}}
    out.mkdir(parents=True, exist_ok=True)
    for ext in ("json", "csv"):
        # Replace each completed export atomically so the UI never reads half a file.
        tmp = out / f"benchmark.{ext}.tmp"
        with tmp.open("w", encoding="utf-8", newline="") as file:
            if ext == "json":
                json.dump(data, file, separators=(",", ":"))
            else:
                writer = csv.DictWriter(file, fieldnames=list(results[0]))
                writer.writeheader()
                writer.writerows({k: json.dumps(v) if isinstance(v, list) else v for k, v in r.items()} for r in results)
        tmp.replace(out / f"benchmark.{ext}")
    print(json.dumps({"cases": len(pairs), "profile": mode, "summary": data["summary"]}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--per-class", type=int, default=20, choices=range(1, 51), metavar="1-50")
    parser.add_argument("--mode", choices=("offline", "groq", "ollama"), default="offline")
    parser.add_argument("--embedding", choices=("concept", "sentence"), default="concept")
    parser.add_argument("--out", type=Path, default=Path("research/results"))
    args = parser.parse_args()
    from dotenv import load_dotenv
    load_dotenv()
    run(args.seed, args.per_class, args.mode, args.embedding, args.out)


if __name__ == "__main__":
    main()

