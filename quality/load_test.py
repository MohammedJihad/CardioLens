"""Load, concurrency and rate-limit test against a REAL uvicorn process.

    python quality/load_test.py            # prints a JSON summary
    python quality/load_test.py --out quality/load_test_results.json

Starts its own server on a free local port (nothing is deployed, nothing leaves
the machine), runs three experiments, then stops the server:

1. Latency/throughput at concurrency 1, 8 and 32 (rate limit disabled).
2. Correctness under concurrency: 200 mixed requests sent 32-at-a-time must
   return exactly the same JSON as the same requests sent one by one.
3. Rate-limit integrity under concurrency: N concurrent bursts from one client
   must yield exactly RATE_LIMIT 200s and the rest 429s (no lost updates).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import socket
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src.predict import EXAMPLE  # noqa: E402


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _start(rate_limit: int):
    port = _free_port()
    env = {**os.environ, "RATE_LIMIT_PER_MINUTE": str(rate_limit), "PYTHONUTF8": "1"}
    log = tempfile.TemporaryFile()
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1",
         "--port", str(port), "--log-level", "warning", "--no-access-log"],
        cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=log)
    url = f"http://127.0.0.1:{port}"
    for _ in range(300):
        try:
            if httpx.get(f"{url}/ready", timeout=2).status_code == 200:
                return proc, url
        except httpx.HTTPError:
            pass
        time.sleep(0.2)
        if proc.poll() is not None:
            break
    proc.kill()
    log.seek(0)
    tail = log.read().decode(errors="replace")[-2000:]
    raise RuntimeError(f"server did not become ready. Server log tail: {tail}")


def _records(n: int, seed: int = 0) -> list[dict]:
    rng = random.Random(seed)
    out = []
    for _ in range(n):
        out.append({"age": rng.randint(30, 77), "sex": rng.randint(0, 1), "cp": rng.randint(0, 3),
                    "trestbps": rng.randint(94, 200), "chol": rng.randint(126, 564),
                    "fbs": rng.randint(0, 1), "restecg": rng.randint(0, 2),
                    "thalach": rng.randint(71, 202), "exang": rng.randint(0, 1),
                    "oldpeak": round(rng.uniform(0, 6.2), 1), "slope": rng.randint(0, 2),
                    "ca": rng.randint(0, 3), "thal": rng.randint(1, 3)})
    return out


async def _run(url: str, records: list[dict], concurrency: int):
    sem = asyncio.Semaphore(concurrency)
    lat, results = [], [None] * len(records)
    async with httpx.AsyncClient(timeout=120) as client:
        async def one(i, rec):
            async with sem:
                t = time.perf_counter()
                r = await client.post(f"{url}/predict", json=rec)
                lat.append(time.perf_counter() - t)
                results[i] = (r.status_code, r.json() if r.status_code == 200 else None)
        t0 = time.perf_counter()
        await asyncio.gather(*(one(i, r) for i, r in enumerate(records)))
        wall = time.perf_counter() - t0
    q = statistics.quantiles(lat, n=20)
    return results, {"concurrency": concurrency, "requests": len(records),
                     "p50_ms": round(statistics.median(lat) * 1000),
                     "p95_ms": round(q[18] * 1000), "max_ms": round(max(lat) * 1000),
                     "throughput_rps": round(len(records) / wall, 1)}


def main() -> dict:
    summary = {"machine_note": "local Windows laptop, single uvicorn worker; NOT the free-tier host"}
    proc, url = _start(rate_limit=1_000_000)
    try:
        perf = []
        for c in (1, 8, 32):
            _, stats = asyncio.run(_run(url, _records(64 if c == 1 else 160, seed=c), c))
            perf.append(stats)
        summary["latency"] = perf

        recs = _records(200, seed=42)
        seq, _ = asyncio.run(_run(url, recs, 1))
        par, _ = asyncio.run(_run(url, recs, 32))
        summary["concurrency_correctness"] = {
            "requests": len(recs),
            "all_200": all(s == 200 for s, _ in seq + par),
            "identical_to_sequential": seq == par,
        }
    finally:
        proc.kill()

    limit = 30
    proc, url = _start(rate_limit=limit)
    try:
        res, _ = asyncio.run(_run(url, [EXAMPLE] * 100, 50))
        codes = [s for s, _ in res]
        summary["rate_limit_under_concurrency"] = {
            "limit": limit, "burst": 100, "concurrency": 50,
            "ok_200": codes.count(200), "limited_429": codes.count(429),
            "exact": codes.count(200) == limit and codes.count(429) == 100 - limit,
        }
    finally:
        proc.kill()
    return summary


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out")
    args = ap.parse_args()
    result = main()
    text = json.dumps(result, indent=2)
    print(text)
    if args.out:
        Path(args.out).write_text(text + "\n", encoding="utf-8")
