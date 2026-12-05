"use client";

import { useState } from "react";
import evidence from "@/data/threshold-evidence.json";
import { ConfusionMatrix } from "@/components/results/confusion-matrix";
import { Card } from "@/components/ui/card";

export function ThresholdExplorer() {
  const [index, setIndex] = useState(0);
  const row = evidence.rows[index];
  const n = row.TP + row.TN + row.FP + row.FN;
  return (
    <Card className="my-s7 p-s6">
      <p className="eyebrow">Explore the frozen evidence</p>
      <h2 className="mt-s3 text-2xl">One model. Different tradeoffs.</h2>
      <p className="mt-s3 max-w-measure text-muted">
        Move between recorded operating points to see how errors change on the same held-out set.
        This is a post-hoc teaching exercise, not a way to choose a new threshold.
        The historical operating point was selected using training out-of-fold predictions.
      </p>
      <label htmlFor="threshold-point" className="mt-s6 block font-mono">
        Recorded threshold: {row.threshold.toFixed(2)}
      </label>
      <input id="threshold-point" type="range" min={0} max={evidence.rows.length - 1}
        step={1} value={index} onChange={(e) => setIndex(Number(e.target.value))}
        aria-valuetext={`Threshold ${row.threshold.toFixed(2)}`}
        className="my-s4 min-h-[44px] w-full accent-[var(--accent)]" />
      <div aria-live="polite" aria-atomic="true" className="mb-s5 flex flex-wrap gap-s5 font-mono text-sm">
        <span>Sensitivity {row.sensitivity_recall.toFixed(3)}</span>
        <span>Specificity {row.specificity.toFixed(3)}</span>
        <span>Precision {row.precision.toFixed(3)}</span>
        <span>F1 {row.f1.toFixed(3)}</span>
      </div>
      <ConfusionMatrix tp={row.TP} fp={row.FP} tn={row.TN} fn={row.FN}
        caption={`Observed counts at ${row.threshold.toFixed(2)}; ${n} held-out records.`} />
      <details className="mt-s6">
        <summary className="cursor-pointer py-s3">Read all recorded points</summary>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-sm">
            <caption className="py-s3 text-left">Frozen test sweep; no interpolation or new predictions.</caption>
            <thead><tr>{["Threshold", "Sensitivity", "Specificity", "TP", "FP", "TN", "FN"].map(h => <th key={h} scope="col" className="p-s2">{h}</th>)}</tr></thead>
            <tbody>{evidence.rows.map(r => <tr key={r.threshold} className="border-t border-border">
              {[r.threshold.toFixed(2), r.sensitivity_recall.toFixed(3), r.specificity.toFixed(3), r.TP, r.FP, r.TN, r.FN].map((v,i) => <td key={i} className="p-s2">{v}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>
      <p className="mt-s4 text-sm text-muted">Source: {evidence.source}. Perfect sensitivity in this small sample is not a guarantee for new records. No model or research result is changed by this control.</p>
    </Card>
  );
}
