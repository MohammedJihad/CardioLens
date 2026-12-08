"""Audit experiments. Runs against a scratch copy of the repo; writes nothing to it."""
import sys, json, time, warnings
warnings.filterwarnings("ignore")
sys.path.insert(0, ".")
import numpy as np, pandas as pd, joblib
from sklearn.metrics import roc_auc_score, brier_score_loss
from src import config
from src.train import split
from src.data import load_processed
from src import external_data as ed
from src.schema import harmonize

out = {}
bundle = joblib.load(config.MODEL_PATH); model = bundle["model"]
df = load_processed(save=False)
Xtr, Xte, ytr, yte = split(df)
p = model.predict_proba(Xte)[:, 1]
out["test_auc"] = round(roc_auc_score(yte, p), 4)
out["test_brier"] = round(brier_score_loss(yte, p), 4)
out["test_unique_probs"] = int(len(np.unique(np.round(p, 6))))
np.save(sys.argv[1] + "_test.npy", p)

# artefact codes in the Kaggle CSV that were NaN in original UCI
out["ca_eq_4_rows"] = int((df.ca == 4).sum()); out["thal_eq_0_rows"] = int((df.thal == 0).sum())

# --- external: as-reported harmonisation vs corrected harmonisation ----------
CORRECT = {  # original UCI value -> Kaggle/training value (verified by counts + disease rates)
    "cp": {1: 3, 2: 1, 3: 2, 4: 0},
    "slope": {1: 2, 2: 1, 3: 0},
    "thal": {3: 2, 6: 1, 7: 3},
    "restecg": {0: 1, 1: 2, 2: 0},
}
ext = {}
allp = []
for name in ed.SOURCES:
    Xr, y, raw = ed.load_cohort(name)                # project's own (as reported)
    pr = model.predict_proba(Xr)[:, 1]
    Xc = raw[config.FEATURES].copy()
    for c, m in CORRECT.items():
        Xc[c] = Xc[c].map(m)
    pc = model.predict_proba(Xc)[:, 1]
    allp.append(pr)
    ext[name] = dict(n=int(len(y)), base_rate=round(float(y.mean()), 3),
                     reported_auc=round(roc_auc_score(y, pr), 3), reported_brier=round(brier_score_loss(y, pr), 3),
                     reported_mean_pred=round(float(pr.mean()), 3),
                     corrected_auc=round(roc_auc_score(y, pc), 3), corrected_brier=round(brier_score_loss(y, pc), 3),
                     corrected_mean_pred=round(float(pc.mean()), 3))
out["external"] = ext
np.save(sys.argv[1] + "_ext.npy", np.concatenate(allp))

# --- UI label check: what the /try form calls each code vs what it means ----
UI = {"cp": ["typical angina", "atypical angina", "non-anginal pain", "asymptomatic"],
      "slope": ["upsloping", "flat", "downsloping"],
      "restecg": ["normal", "ST-T abnormality", "LV hypertrophy"],
      "thal": ["unknown", "normal", "fixed defect", "reversible defect"]}
TRUE = {"cp": ["asymptomatic", "atypical angina", "non-anginal pain", "typical angina"],
        "slope": ["downsloping", "flat", "upsloping"],
        "restecg": ["LV hypertrophy", "normal", "ST-T abnormality"],
        "thal": ["missing(artefact)", "fixed defect", "normal", "reversible defect"]}
base = {"age": 58, "sex": 1, "cp": 2, "trestbps": 132, "chol": 224, "fbs": 0, "restecg": 1,
        "thalach": 150, "exang": 0, "oldpeak": 1.0, "slope": 1, "ca": 0, "thal": 2}
ui = {}
for f in UI:
    rows = []
    for v in range(len(UI[f])):
        r = dict(base); r[f] = v
        s = float(model.predict_proba(pd.DataFrame([r])[config.FEATURES])[:, 1][0])
        rows.append({"code": v, "ui_label": UI[f][v], "true_meaning": TRUE[f][v],
                     "train_disease_rate": round(float(df[df[f] == v].heart_disease.mean()), 2),
                     "score": round(s, 3)})
    ui[f] = rows
out["ui_label_check"] = ui

# --- latency of the live endpoint (in-process) ------------------------------
from fastapi.testclient import TestClient
from api.main import app
from src.predict import EXAMPLE
c = TestClient(app); c.post("/predict", json=EXAMPLE)
ts = []
for _ in range(5):
    t = time.perf_counter(); r = c.post("/predict", json=EXAMPLE); ts.append(time.perf_counter() - t)
out["predict_latency_s_median"] = round(float(np.median(ts)), 3)
t = time.perf_counter(); [model.predict_proba(pd.DataFrame([EXAMPLE])[config.FEATURES]) for _ in range(14)]
out["14_raw_predicts_s"] = round(time.perf_counter() - t, 3)
t = time.perf_counter(); joblib.load(config.MODEL_PATH); out["joblib_load_s"] = round(time.perf_counter() - t, 3)
out["predict_response"] = r.json()
print(json.dumps(out, indent=1))
