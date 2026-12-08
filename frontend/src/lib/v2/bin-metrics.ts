/**
 * Metrics recomputed from binned (prediction, outcome) pairs for the
 * interactive labs. Each bin is [n, events, mean logit]. Values are close to,
 * not identical with, the exact record-level metrics in studies.json — pages
 * label them as approximate. Self-contained (no imports) for the Node tests.
 */
export type Bin = [number, number, number];

const sig = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
const EPS = 1e-6;

/** Apply a logistic recalibration p' = sigmoid(a + b·logit p) to every bin. */
export function transform(bins: Bin[], intercept = 0, slope = 1) {
  return bins.map(([n, e, z]) => ({ n, e, p: sig(intercept + slope * z) }));
}

export function summarize(rows: { n: number; e: number; p: number }[]) {
  let N = 0, E = 0, sumP = 0, brier = 0, ll = 0;
  for (const { n, e, p } of rows) {
    const q = Math.min(Math.max(p, EPS), 1 - EPS);
    N += n; E += e; sumP += n * q;
    brier += e * (1 - q) ** 2 + (n - e) * q ** 2;
    ll += -(e * Math.log(q) + (n - e) * Math.log(1 - q));
  }
  // AUC: probability a random event outranks a random non-event (ties = ½).
  const sorted = [...rows].sort((a, b) => a.p - b.p);
  let negBelow = 0, conc = 0;
  for (const r of sorted) {
    conc += r.e * (negBelow + 0.5 * (r.n - r.e));
    negBelow += r.n - r.e;
  }
  const auc = E > 0 && N - E > 0 ? conc / (E * (N - E)) : NaN;
  const prev = E / N;
  const brierNull = prev * (1 - prev);
  return { n: N, events: E, observed: prev, meanPred: sumP / N, oe: E / sumP,
    brier: brier / N, scaledBrier: 1 - brier / N / brierNull, logLoss: ll / N, auc };
}

/** Reliability points over `groups` equal-count groups (by cumulative n). */
export function reliability(rows: { n: number; e: number; p: number }[], groups = 10) {
  const sorted = [...rows].sort((a, b) => a.p - b.p);
  const N = sorted.reduce((a, r) => a + r.n, 0);
  const out: { predicted: number; observed: number; n: number }[] = [];
  let acc = { n: 0, e: 0, s: 0 };
  let target = N / groups;
  let cum = 0;
  for (const r of sorted) {
    acc = { n: acc.n + r.n, e: acc.e + r.e, s: acc.s + r.n * r.p };
    cum += r.n;
    if (cum >= target - 1e-9 || r === sorted[sorted.length - 1]) {
      if (acc.n > 0) out.push({ predicted: acc.s / acc.n, observed: acc.e / acc.n, n: acc.n });
      acc = { n: 0, e: 0, s: 0 };
      target += N / groups;
    }
  }
  const ece = out.reduce((a, g) => a + (g.n / N) * Math.abs(g.observed - g.predicted), 0);
  return { points: out, ece };
}
