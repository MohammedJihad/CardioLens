"use client";

import * as React from "react";
import { reliability, summarize, transform, type Bin } from "@/lib/v2/bin-metrics";
import { ReliabilityChart } from "./charts";

/**
 * DriftDial — move the baseline (an odds multiplier) of NHANES III predictions
 * and watch O/E and the reliability curve respond while ROC-AUC stays fixed.
 * The "measured drift" button applies the cross-fitted shift from R2.
 */
export function DriftDial({ bins, measuredLogit }: { bins: Bin[]; measuredLogit: number }) {
  const [shift, setShift] = React.useState(0);
  const base = transform(bins);
  const moved = transform(bins, shift, 1);
  const s0 = summarize(base), s1 = summarize(moved);
  const r1 = reliability(moved), r0 = reliability(base);
  const oddsX = Math.exp(shift);
  return (
    <div className="figure p-s5 md:p-s6">
      <div className="grid gap-s6 lg:grid-cols-[1.2fr_1fr]">
        <ReliabilityChart max={0.22} title="NHANES III reliability as the baseline is shifted"
          series={[
            { key: "frozen", label: "frozen model (anchored to 1999–2008)", color: "var(--text-muted)", dashed: true, points: r0.points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n })) },
            { key: "moved", label: `baseline ×${oddsX.toFixed(2)} on the odds scale`, color: "var(--c-amber)", points: r1.points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n })) },
          ]} />
        <div>
          <label htmlFor="drift" className="text-sm text-ink">Era baseline · odds multiplier</label>
          <div className="mt-s1 flex items-baseline justify-between">
            <span data-testid="drift-multiplier" className="num font-display text-4xl text-ink">×{oddsX.toFixed(2)}</span>
            <button type="button" onClick={() => setShift(measuredLogit)}
              className="min-h-[36px] rounded-sm border border-border bg-subtle px-s3 text-sm text-ink hover:border-border-strong">
              Apply measured drift ×{Math.exp(measuredLogit).toFixed(2)}
            </button>
          </div>
          <input id="drift" type="range" className="cl-range mt-s2" min={-1} max={1.2} step={0.01} value={shift} onChange={(e) => setShift(Number(e.target.value))}
            aria-valuetext={`odds multiplier ${oddsX.toFixed(2)}`} />
          <div className="flex justify-between font-mono text-2xs text-muted"><span>×0.37</span><span>×1</span><span>×3.3</span></div>
          <dl className="mt-s5 grid grid-cols-2 gap-s4 border-t border-border pt-s4">
            <div><dt className="kicker">ROC-AUC</dt><dd data-testid="drift-auc" className="num font-mono text-2xl text-ink">{s1.auc.toFixed(3)}</dd><dd className="text-2xs text-muted">identical at every setting</dd></div>
            <div><dt className="kicker">Observed / expected</dt><dd data-testid="drift-oe" className="num font-mono text-2xl text-ink">{s1.oe.toFixed(2)}</dd><dd className="text-2xs text-muted">frozen model: {s0.oe.toFixed(2)}</dd></div>
            <div><dt className="kicker">Log loss</dt><dd className="num font-mono text-lg text-ink">{s1.logLoss.toFixed(4)}</dd></div>
            <div><dt className="kicker">Mean predicted</dt><dd className="num font-mono text-lg text-ink">{s1.meanPred.toFixed(3)}</dd><dd className="text-2xs text-muted">observed {s0.observed.toFixed(3)}</dd></div>
          </dl>
          <p className="mt-s4 text-2xs leading-relaxed text-muted">
            A single number — the era&apos;s baseline — moves every probability together. The order of people does not change, so
            ranking metrics cannot see it. Values recomputed from binned predictions; exact figures are in the table below.
          </p>
        </div>
      </div>
    </div>
  );
}
