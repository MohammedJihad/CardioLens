"""Alternative-modelling experiments (scratch only; nothing written to the repo)."""
import sys, json, warnings
warnings.filterwarnings("ignore")
sys.path.insert(0, ".")
import numpy as np, pandas as pd
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.calibration import CalibratedClassifierCV
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.metrics import roc_auc_score, brier_score_loss
from src import config, external_data as ed
from src.data import load_processed

CORRECT = {"cp": {1: 3, 2: 1, 3: 2, 4: 0}, "slope": {1: 2, 2: 1, 3: 0},
           "thal": {3: 2, 6: 1, 7: 3}, "restecg": {0: 1, 1: 2, 2: 0}}
df = load_processed(save=False)
df.loc[df.ca == 4, "ca"] = np.nan; df.loc[df.thal == 0, "thal"] = np.nan   # restore true missingness
cohorts = {"Cleveland": (df[config.FEATURES].astype(float), df.heart_disease.values)}
for n in ed.SOURCES:
    _, y, raw = ed.load_cohort(n)
    X = raw[config.FEATURES].copy()
    for c, m in CORRECT.items():
        X[c] = X[c].map(m)
    cohorts[n] = (X.astype(float), y.values)

def pipe(est, num, cat, ind=False):
    nump = Pipeline([("i", SimpleImputer(strategy="median", add_indicator=ind)), ("s", StandardScaler())])
    catp = Pipeline([("i", SimpleImputer(strategy="most_frequent", add_indicator=ind)),
                     ("o", OneHotEncoder(handle_unknown="ignore"))])
    return Pipeline([("p", ColumnTransformer([("n", nump, num), ("c", catp, cat)])), ("m", est)])

NUM = config.NUMERIC_FEATURES; CAT = config.CATEGORICAL_FEATURES
CORE_NUM = ["age", "trestbps", "thalach", "oldpeak"]; CORE_CAT = ["sex", "cp", "exang", "fbs", "restecg"]
res = {}
# 1) repeated CV on Cleveland: is RF really better than LR?
X, y = cohorts["Cleveland"]
rcv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
for name, est in {"LR(C=1)": LogisticRegression(max_iter=2000),
                  "LR(C=0.1)": LogisticRegression(C=0.1, max_iter=2000),
                  "RF": RandomForestClassifier(300, random_state=0, n_jobs=-1)}.items():
    s = cross_val_score(pipe(est, NUM, CAT), X, y, cv=rcv, scoring="roc_auc", n_jobs=1)
    res[f"repCV_full_{name}"] = f"{s.mean():.3f} ± {s.std():.3f}"
for name, est in {"LR(C=0.1)": LogisticRegression(C=0.1, max_iter=2000),
                  "RF": RandomForestClassifier(300, random_state=0, n_jobs=-1)}.items():
    s = cross_val_score(pipe(est, CORE_NUM, CORE_CAT), X, y, cv=rcv, scoring="roc_auc", n_jobs=1)
    res[f"repCV_core9_{name}"] = f"{s.mean():.3f} ± {s.std():.3f}"

# 2) Leave-one-site-out across all 4 cohorts (920 pts), core features, + recalibration-free
def lsoo(est_fn, num, cat, ind):
    out = {}
    for test in cohorts:
        Xtr = pd.concat([cohorts[k][0] for k in cohorts if k != test])
        ytr = np.concatenate([cohorts[k][1] for k in cohorts if k != test])
        Xte, yte = cohorts[test]
        m = CalibratedClassifierCV(pipe(est_fn(), num, cat, ind), method="sigmoid", cv=5).fit(Xtr, ytr)
        p = m.predict_proba(Xte)[:, 1]
        out[test] = dict(auc=round(roc_auc_score(yte, p), 3), brier=round(brier_score_loss(yte, p), 3),
                         mean_pred=round(float(p.mean()), 3), base=round(float(yte.mean()), 3))
    return out
res["LOSO_core9_LR"] = lsoo(lambda: LogisticRegression(C=0.1, max_iter=2000), CORE_NUM, CORE_CAT, False)
res["LOSO_all13_HGB_missing_indicators"] = lsoo(
    lambda: HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=200, random_state=0),
    NUM, CAT, True)
# 3) Cleveland-only core-9 LR, applied externally (is a simpler model more transportable?)
Xc, yc = cohorts["Cleveland"]
m = CalibratedClassifierCV(pipe(LogisticRegression(C=0.1, max_iter=2000), CORE_NUM, CORE_CAT),
                           method="sigmoid", cv=5).fit(Xc, yc)
res["ClevelandOnly_core9_LR_external"] = {
    k: dict(auc=round(roc_auc_score(cohorts[k][1], m.predict_proba(cohorts[k][0])[:, 1]), 3),
            brier=round(brier_score_loss(cohorts[k][1], m.predict_proba(cohorts[k][0])[:, 1]), 3))
    for k in ed.SOURCES}
print(json.dumps(res, indent=1))
