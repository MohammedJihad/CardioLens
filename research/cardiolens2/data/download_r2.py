"""Download the R2 validation data (PROTOCOL_R2.md §3): NHANES III adult/exam/lab
files + their SAS layouts, NHANES 2009-2010 files, and the 2019 public-use linked
mortality files. CDC/NCHS public-domain data; lands in data/raw/ (git-ignored).
Writes data/download_manifest_r2.json with SHA-256 per file.

    python research/cardiolens2/data/download_r2.py
"""
from __future__ import annotations

import hashlib
import json

from download import HERE, LMF, NHANES, RAW, fetch

N3 = "https://wwwn.cdc.gov/nchs/data/nhanes3/1a/{name}"
N3_LMF = ("https://ftp.cdc.gov/pub/Health_Statistics/NCHS/datalinkage/linked_mortality/"
          "NHANES_III_MORT_2019_PUBLIC.dat")
F_FILES = ["DEMO_F", "BPX_F", "BPQ_F", "SMQ_F", "DIQ_F", "BMX_F", "MCQ_F", "TCHOL_F", "HDL_F", "GHB_F"]


def main() -> None:
    (RAW / "nhanes3").mkdir(parents=True, exist_ok=True)
    targets = [(N3.format(name=n), RAW / "nhanes3" / n)
               for n in ("adult.sas", "exam.sas", "lab.sas", "adult.dat", "exam.dat", "lab.dat")]
    targets.append((N3_LMF, RAW / "nhanes3" / "NHANES_III_MORT_2019_PUBLIC.dat"))
    targets += [(NHANES.format(year=2009, name=n), RAW / f"{n}.xpt") for n in F_FILES]
    targets.append((LMF.format(a=2009, b=2010), RAW / "NHANES_2009_2010_MORT_2019_PUBLIC.dat"))
    manifest = {}
    for url, dest in targets:
        fetch(url, dest)
        manifest[dest.relative_to(RAW).as_posix()] = {
            "url": url, "bytes": dest.stat().st_size,
            "sha256": hashlib.sha256(dest.read_bytes()).hexdigest()}
        print("ok", dest.name, dest.stat().st_size)
    (HERE / "download_manifest_r2.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
