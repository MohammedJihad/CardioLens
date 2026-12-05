"""Read-only artifact and frontend evidence guard. Run from any directory."""
from pathlib import Path
import hashlib,json,csv

ROOT=Path(__file__).resolve().parents[1]
def main():
    manifest=json.loads((ROOT/'quality/frozen-manifest.json').read_text())
    actual={p.relative_to(ROOT).as_posix() for d in ('src','models','reports','data','notebooks','tests') for p in (ROOT/d).rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.suffix != '.pyc'}
    assert actual == set(manifest), 'Protected file inventory changed'
    for name,digest in manifest.items():
        assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==digest, f'Frozen file changed: {name}'
    evidence=json.loads((ROOT/'frontend/src/data/threshold-evidence.json').read_text())
    source=ROOT/evidence['source']
    assert hashlib.sha256(source.read_bytes()).hexdigest()==evidence['sha256']
    expected=[{k:float(v) for k,v in r.items()} for r in csv.DictReader(source.open())]
    assert evidence['rows']==expected, 'Threshold snapshot drift'
    for row in expected:
        assert sum(row[k] for k in ('TP','FP','TN','FN'))==61
        assert abs(row['specificity']-row['TN']/(row['TN']+row['FP']))<0.00051
        assert abs(row['sensitivity_recall']-row['TP']/(row['TP']+row['FN']))<0.00051
    print(f'PASS: {len(manifest)} frozen files unchanged; all {len(expected)} threshold rows match sources and counts.')
if __name__=='__main__': main()
