"""Read-only artifact and frontend evidence guard. Run from any directory.

    python quality/verify_frozen.py               # verify
    python quality/verify_frozen.py --rebaseline  # only after an APPROVED, documented change
"""
from pathlib import Path
import csv
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
PROTECTED = ('src', 'models', 'reports', 'data', 'notebooks', 'tests')
TEXT_SUFFIXES = {'.py', '.md', '.csv', '.json', '.txt', '.data', '.ipynb'}
CRLF, LF = bytes([13, 10]), bytes([10])


def digest(path):
    """SHA-256 that ignores CRLF vs LF in text files, so a Windows checkout
    (core.autocrlf=true) and a Linux checkout of the same commit agree."""
    data = path.read_bytes()
    if path.suffix in TEXT_SUFFIXES:
        data = data.replace(CRLF, LF)
    return hashlib.sha256(data).hexdigest()


def inventory():
    return {p.relative_to(ROOT).as_posix()
            for d in PROTECTED for p in (ROOT / d).rglob('*')
            if p.is_file() and '__pycache__' not in p.parts and p.suffix != '.pyc'}


def write_manifest():
    """Re-baseline after an APPROVED change to protected files (document it in docs/evolution/)."""
    m = {n: digest(ROOT / n) for n in sorted(inventory())}
    (ROOT / 'quality/frozen-manifest.json').write_text(json.dumps(m, indent=2) + '\n', encoding='utf-8')
    print(f'Re-baselined {len(m)} protected files.')


def main():
    manifest = json.loads((ROOT / 'quality/frozen-manifest.json').read_text(encoding='utf-8'))
    assert inventory() == set(manifest), 'Protected file inventory changed'
    for name, expected in manifest.items():
        assert digest(ROOT / name) == expected, f'Frozen file changed: {name}'
    evidence = json.loads((ROOT / 'frontend/src/data/threshold-evidence.json').read_text(encoding='utf-8'))
    source = ROOT / evidence['source']
    assert digest(source) == evidence['sha256'], 'Threshold source changed'
    expected_rows = [{k: float(v) for k, v in r.items()} for r in csv.DictReader(source.open())]
    assert evidence['rows'] == expected_rows, 'Threshold snapshot drift'
    for row in expected_rows:
        assert sum(row[k] for k in ('TP', 'FP', 'TN', 'FN')) == 61
        assert abs(row['specificity'] - row['TN'] / (row['TN'] + row['FP'])) < 0.00051
        assert abs(row['sensitivity_recall'] - row['TP'] / (row['TP'] + row['FN'])) < 0.00051
    print(f'PASS: {len(manifest)} frozen files unchanged; '
          f'all {len(expected_rows)} threshold rows match sources and counts.')


if __name__ == '__main__':
    write_manifest() if '--rebaseline' in sys.argv else main()
