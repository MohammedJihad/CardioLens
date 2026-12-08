/** Labels and formatters shared by server and client components (no JSON imports). */
export const MODEL_ORDER = ["logreg", "spline_logreg", "catboost", "lightgbm", "xgboost", "random_forest"] as const;
export type ModelKey = (typeof MODEL_ORDER)[number];
export const MODEL_LABEL: Record<string, string> = {
  logreg: "Logistic regression", spline_logreg: "Spline logistic regression", random_forest: "Random forest",
  xgboost: "XGBoost", lightgbm: "LightGBM", catboost: "CatBoost",
  logreg_balanced: "Logistic regression (balanced weights)", lightgbm_balanced: "LightGBM (balanced weights)",
};
export const MODEL_SHORT: Record<string, string> = {
  logreg: "LR", spline_logreg: "Spline LR", random_forest: "Random forest",
  xgboost: "XGBoost", lightgbm: "LightGBM", catboost: "CatBoost",
};
export const TIER_LABEL: Record<string, string> = {
  tier0_office: "Office measures only",
  tier1_labs: "Office + standard labs",
};

export const FEATURE_LABEL: Record<string, string> = {
  age: "Age", male: "Sex (male)", sbp: "Systolic blood pressure", bmi: "Body-mass index",
  bp_med: "On blood-pressure medication", smoker: "Current smoker", diabetes: "Diagnosed diabetes",
  total_chol: "Total cholesterol", hdl: "HDL cholesterol", hba1c: "HbA1c",
};
export const FEATURE_UNIT: Record<string, string> = {
  age: "years", sbp: "mmHg", bmi: "kg/m²", total_chol: "mg/dL", hdl: "mg/dL", hba1c: "%",
};

// ---- formatting --------------------------------------------------------------
export const f3 = (x: number | undefined | null) => (x == null || Number.isNaN(x) ? "—" : x.toFixed(3));
export const f2 = (x: number | undefined | null) => (x == null || Number.isNaN(x) ? "—" : x.toFixed(2));
export const pct = (x: number | undefined | null, d = 1) => (x == null || Number.isNaN(x) ? "—" : `${(x * 100).toFixed(d)}%`);
export const ci = (c?: [number, number] | null, d = 3) => (c ? `${c[0].toFixed(d)}–${c[1].toFixed(d)}` : "—");
export const int = (x: number | undefined | null) => (x == null ? "—" : x.toLocaleString("en-US"));


/** Model score as shown in the explorer: 1 decimal below 10%, whole percent above. */
export function fmtScore(p: number) {
  if (p < 0.001) return "<0.1%";
  return `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
}
