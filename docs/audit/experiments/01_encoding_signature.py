import sys; sys.path.insert(0, '.')
import pandas as pd, numpy as np
from src import data, config
from src.external_data import load_cohort, COLS, EXTERNAL_DIR
from io import StringIO
d = data.clean(data.load_raw())
print("Training (Kaggle CSV) rows", len(d))
for c in ["cp","restecg","slope","thal","ca"]:
    t = d.groupby(c)[config.TARGET].agg(['count','mean']).round(2)
    print("\nTRAIN", c); print(t.T)
def raw(name):
    txt=(EXTERNAL_DIR/name).read_text().splitlines()
    fc=txt[0].split(",")[0].replace(".","",1).lstrip("-")
    body = txt[1:] if not fc.isdigit() else txt
    df=pd.read_csv(StringIO("\n".join(body)),header=None,names=COLS,na_values=["?"])
    df=df.apply(pd.to_numeric,errors='coerce'); df['y']=(df.num>0).astype(int); return df
for n in ["hungarian.data","va.data","switzerland.data"]:
    df=raw(n)
    for c in ["cp","restecg","slope","thal"]:
        print("\nEXT",n,c); print(df.groupby(c)['y'].agg(['count','mean']).round(2).T)
