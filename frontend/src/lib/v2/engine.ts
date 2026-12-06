/**
 * CardioLens 2.0 in-browser scoring engine.
 *
 * Re-implements, exactly, the frozen scikit-learn pipeline
 *   ColumnTransformer[
 *     cont: SimpleImputer(median, add_indicator) -> StandardScaler,
 *     bin:  SimpleImputer(most_frequent, add_indicator)
 *   ] -> LogisticRegression
 * from the exported coefficients (src/data/v2/model-lr.json). Parity with
 * Python is checked on 403 cases by tests/v2-engine.test.mjs (|diff| < 1e-9).
 *
 * Self-contained on purpose (no imports) so the Node test runner can load it.
 * Nothing is sent anywhere: the score is computed on the visitor's device.
 */

export type FeatureKey =
  | "age" | "sbp" | "bmi" | "total_chol" | "hdl" | "hba1c"
  | "male" | "bp_med" | "smoker" | "diabetes";

/** null / undefined = "not known" — imputed exactly as the model was trained. */
export type Profile = Partial<Record<FeatureKey, number | null>>;

export interface TierCoefficients {
  tier: string;
  continuous: string[];
  binary: string[];
  continuous_impute_median: number[];
  binary_impute_most_frequent: number[];
  feature_names_out: string[];
  scaler_mean: number[];
  scaler_scale: number[];
  coef: number[];
  intercept: number;
}

export interface Term {
  /** Column name as emitted by scikit-learn, e.g. "cont__age". */
  column: string;
  /** Original feature this column belongs to. */
  feature: string;
  /** Model-space value (scaled for continuous, raw 0/1 for binary). */
  value: number;
  /** coef × value, on the log-odds scale. */
  contribution: number;
}

export interface Score {
  logit: number;
  probability: number;
  terms: Term[];
  imputed: string[];
}

const isMissing = (v: number | null | undefined): boolean =>
  v === null || v === undefined || Number.isNaN(v);

export const sigmoid = (z: number): number =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));

/** Build the design row in scikit-learn's exact column order. */
export function designRow(m: TierCoefficients, p: Profile): { columns: string[]; values: number[]; features: string[]; imputed: string[] } {
  const columns: string[] = [];
  const values: number[] = [];
  const features: string[] = [];
  const imputed: string[] = [];

  // Continuous block: imputed values, then indicators (only for columns that had
  // missing values during fit, as listed in feature_names_out), all scaled.
  const contNames = m.feature_names_out.filter((n) => n.startsWith("cont__"));
  const contRaw: number[] = [];
  m.continuous.forEach((f, i) => {
    const v = p[f as FeatureKey];
    if (isMissing(v)) imputed.push(f);
    contRaw.push(isMissing(v) ? m.continuous_impute_median[i] : (v as number));
  });
  for (const n of contNames.slice(m.continuous.length)) {
    const f = n.replace("cont__missingindicator_", "");
    contRaw.push(isMissing(p[f as FeatureKey]) ? 1 : 0);
  }
  contNames.forEach((n, i) => {
    columns.push(n);
    values.push((contRaw[i] - m.scaler_mean[i]) / m.scaler_scale[i]);
    features.push(i < m.continuous.length ? m.continuous[i] : n.replace("cont__missingindicator_", ""));
  });

  // Binary block: imputed values, then indicators. Not scaled.
  const binNames = m.feature_names_out.filter((n) => n.startsWith("bin__"));
  m.binary.forEach((f, i) => {
    const v = p[f as FeatureKey];
    if (isMissing(v)) imputed.push(f);
    columns.push(binNames[i]);
    values.push(isMissing(v) ? m.binary_impute_most_frequent[i] : (v as number));
    features.push(f);
  });
  for (const n of binNames.slice(m.binary.length)) {
    const f = n.replace("bin__missingindicator_", "");
    columns.push(n);
    values.push(isMissing(p[f as FeatureKey]) ? 1 : 0);
    features.push(f);
  }
  if (columns.length !== m.coef.length || columns.join() !== m.feature_names_out.join()) {
    throw new Error("design row does not match the exported column order");
  }
  return { columns, values, features, imputed };
}

export function score(m: TierCoefficients, p: Profile): Score {
  const { columns, values, features, imputed } = designRow(m, p);
  let z = m.intercept;
  const terms: Term[] = columns.map((column, i) => {
    const contribution = m.coef[i] * values[i];
    z += contribution;
    return { column, feature: features[i], value: values[i], contribution };
  });
  return { logit: z, probability: sigmoid(z), terms, imputed };
}

/**
 * Per-feature contributions relative to a reference profile, on the log-odds
 * scale. reference logit + Σ deltas === profile logit (exactly, up to float).
 * Missing-indicator columns are folded into their parent feature.
 */
export function contributions(m: TierCoefficients, p: Profile, reference: Profile) {
  const a = score(m, p);
  const r = score(m, reference);
  const byFeature = new Map<string, number>();
  a.terms.forEach((t, i) => {
    byFeature.set(t.feature, (byFeature.get(t.feature) ?? 0) + t.contribution - r.terms[i].contribution);
  });
  return {
    referenceLogit: r.logit,
    referenceProbability: r.probability,
    logit: a.logit,
    probability: a.probability,
    items: [...byFeature.entries()].map(([feature, delta]) => ({ feature, delta })),
  };
}

/** Share (0–100) of a reference population whose score is below `prob`. */
export function percentileOf(prob: number, percentiles: number[]): number {
  // percentiles[k] is the (k+1)th percentile, k = 0..98.
  let k = 0;
  while (k < percentiles.length && prob > percentiles[k]) k++;
  if (k === 0) return 0.5;
  if (k === percentiles.length) return 99.5;
  const lo = percentiles[k - 1];
  const hi = percentiles[k];
  const frac = hi > lo ? (prob - lo) / (hi - lo) : 0;
  return k + frac;
}

/** Odds-scale shift, e.g. the era drift measured in R2 (illustration only). */
export function shiftOdds(prob: number, oddsRatio: number): number {
  const odds = (prob / (1 - prob)) * oddsRatio;
  return odds / (1 + odds);
}
