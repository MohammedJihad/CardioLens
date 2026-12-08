"""Download NHANES 1999–2008 public-use files + 2019 public-use linked mortality.

All sources are CDC/NCHS federal public-domain data (see PROTOCOL.md §2).
Files land in data/raw/ (git-ignored). A SHA-256 manifest of exactly what was
downloaded is written to data/download_manifest.json so a later run can prove it
used identical inputs. Re-running skips files that already exist.

    python research/cardiolens2/data/download.py
"""
from __future__ import annotations

import hashlib
import json
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
NHANES = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{name}.xpt"
LMF = ("https://ftp.cdc.gov/pub/Health_Statistics/NCHS/datalinkage/linked_mortality/"
       "NHANES_{a}_{b}_MORT_2019_PUBLIC.dat")

# Per-cycle file names (NHANES renamed lab files across cycles).
CYCLES = {
    1999: {"suffix": "", "files": ["DEMO", "BPX", "BPQ", "SMQ", "DIQ", "BMX", "MCQ", "LAB13", "LAB10"]},
    2001: {"suffix": "_B", "files": ["DEMO_B", "BPX_B", "BPQ_B", "SMQ_B", "DIQ_B", "BMX_B", "MCQ_B", "L13_B", "L10_B"]},
    2003: {"suffix": "_C", "files": ["DEMO_C", "BPX_C", "BPQ_C", "SMQ_C", "DIQ_C", "BMX_C", "MCQ_C", "L13_C", "L10_C"]},
    2005: {"suffix": "_D", "files": ["DEMO_D", "BPX_D", "BPQ_D", "SMQ_D", "DIQ_D", "BMX_D", "MCQ_D", "TCHOL_D", "HDL_D", "GHB_D"]},
    2007: {"suffix": "_E", "files": ["DEMO_E", "BPX_E", "BPQ_E", "SMQ_E", "DIQ_E", "BMX_E", "MCQ_E", "TCHOL_E", "HDL_E", "GHB_E"]},
}


def fetch(url: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    req = urllib.request.Request(url, headers={"User-Agent": "research-download-script"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:  # noqa: S310 — fixed CDC URLs
                data = r.read()
            if data[:15].lower().startswith(b"<!doctype html") or data[:6].lower() == b"<html>":
                raise ValueError(f"got an HTML page instead of data for {url}")
            dest.write_bytes(data)
            return
        except Exception:  # noqa: BLE001
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for year, spec in CYCLES.items():
        for name in spec["files"]:
            url = NHANES.format(year=year, name=name)
            dest = RAW / f"{name}.xpt"
            fetch(url, dest)
            manifest[dest.name] = {"url": url, "sha256": hashlib.sha256(dest.read_bytes()).hexdigest()}
        url = LMF.format(a=year, b=year + 1)
        dest = RAW / f"NHANES_{year}_{year + 1}_MORT_2019_PUBLIC.dat"
        fetch(url, dest)
        manifest[dest.name] = {"url": url, "sha256": hashlib.sha256(dest.read_bytes()).hexdigest()}
        print(f"cycle {year}-{year + 1}: ok")
    (HERE / "download_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"{len(manifest)} files; manifest written")


if __name__ == "__main__":
    main()
