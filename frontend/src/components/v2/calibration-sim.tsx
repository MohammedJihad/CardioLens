"use client";

import * as React from "react";
import { reliability, summarize, transform, type Bin } from "@/lib/v2/bin-metrics";
import { ReliabilityChart } from "./charts";
import { Segmented } from "./ui";
import { cn } from "@/lib/utils";

export type Arm = { key: string; label: string; bins: Bin[] };

const PRESETS = [
  { id: "honest", label: "As fitted", slope: 1, shift: 0 },
  { id: "over", label: "Over-confident", slope: 1.8, shift: 0.9 },
  { id: "under", label: "Timid", slope: 0.5, shift: -1.4 },
  { id: "inflated", label: "Inflated level", slope: 1, shift: 1.2 },
];

export function CalibrationSim({ arms }: { arms: Arm[] }) {
  const [armKey, setArmKey] = React.useState(arms[0].key);
  const [slope, setSlope] = React.useState(1);
  const [shift, setShift] = React.useState(0);
  const arm = arms.find((a) => a.key === armKey)!;

  // Transform about the arm's own mean logit so "slope" spreads predictions around their centre.
  const centre = React.useMemo(() => {
    const n = arm.bins.reduce((s, b) => s + b[0], 0);
    return arm.bins.reduce((s, b) => s + b[0] * b[2], 0) / n;
  }, [arm]);
  const base = React.useMemo(() => transform(arm.bins), [arm]);
  const moved = React.useMemo(() => transform(arm.bins.map(([n, e, z]) => [n, e, centre + (z - centre)] as Bin), shift + centre * (1 - slope), slope), [arm, slope, shift, centre]);
  const s0 = summarize(base), s1 = summarize(moved);
  const r0 = reliability(base), r1 = reliability(moved);
  const changed = slope !== 1 || shift !== 0;
  const max = Math.min(0.6, Math.max(0.08, ...r1.points.map((p) => Math.max(p.predicted, p.observed)), ...r0.points.map((p) => p.observed)) * 1.1);

  return (
    <div className="figure p-s5 md:p-s6">
      <div className="flex flex-col gap-s3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented label="Prediction set" value={armKey} onChange={(v) => { setArmKey(v); }} options={arms.map((a) => ({ value: a.key, label: a.label }))} />
        <div className="flex flex-wrap gap-s2">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => { setSlope(p.slope); setShift(p.shift); }}
              aria-pressed={slope === p.slope && shift === p.shift}
              className={cn("min-h-[36px] rounded-sm border px-s3 text-sm transition-colors",
                slope === p.slope && shift === p.shift ? "border-border-strong bg-surface text-ink" : "border-border text-muted hover:text-ink")}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-s5 grid gap-s6 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <ReliabilityChart max={max} title="Reliability curve: predicted versus observed, by decile of predicted risk"
            series={[
              { key: "base", label: "as fitted", color: "var(--text-muted)", dashed: true, points: r0.points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n })) },
              { key: "moved", label: changed ? "after your distortion" : "as fitted (move a slider)", color: "var(--c-amber)", points: r1.points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n })) },
            ]} />
        </div>
        <div>
          <div className="space-y-s4">
            <Slider id="slope" label="Spread (calibration slope of the distortion)" min={0.3} max={2.5} step={0.05} value={slope} onChange={setSlope}
              hint={slope > 1 ? "predictions pushed to the extremes — over-confident" : slope < 1 ? "predictions squeezed to the middle — timid" : "unchanged"} />
            <Slider id="shift" label="Level (log-odds shift)" min={-2} max={2} step={0.05} value={shift} onChange={setShift}
              hint={shift > 0 ? `every prediction ×${Math.exp(shift).toFixed(2)} on the odds scale` : shift < 0 ? `every prediction ÷${Math.exp(-shift).toFixed(2)} on the odds scale` : "unchanged"} />
          </div>
          <dl className="mt-s5 grid grid-cols-2 gap-x-s4 gap-y-s3 border-t border-border pt-s4">
            <Metric label="ROC-AUC" a={s0.auc} b={s1.auc} d={3} note="ranking — untouched by any monotone distortion" />
            <Metric label="Obs / exp" a={s0.oe} b={s1.oe} d={2} />
            <Metric label="Log loss" a={s0.logLoss} b={s1.logLoss} d={4} lowerBetter />
            <Metric label="Brier" a={s0.brier} b={s1.brier} d={4} lowerBetter />
            <Metric label="ECE (10 groups)" a={r0.ece} b={r1.ece} d={4} lowerBetter />
            <Metric label="Mean predicted" a={s0.meanPred} b={s1.meanPred} d={3} note={`observed ${s0.observed.toFixed(3)}`} />
          </dl>
          <p className="mt-s4 text-2xs leading-relaxed text-muted">
            Recomputed live from {s0.n.toLocaleString("en-US")} predictions aggregated into fine logit bins (no record-level data
            ships to the browser); values are within a few thousandths of the exact record-level metrics.
          </p>
        </div>
      </div>
    </div>
  );
}

function Slider({ id, label, min, max, step, value, onChange, hint }: { id: string; label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; hint: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-s3">
        <label htmlFor={id} className="text-sm text-ink">{label}</label>
        <span className="num font-mono text-sm text-ink">{value.toFixed(2)}</span>
      </div>
      <input id={id} type="range" className="cl-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <p className="text-2xs text-muted">{hint}</p>
    </div>
  );
}

function Metric({ label, a, b, d, note, lowerBetter }: { label: string; a: number; b: number; d: number; note?: string; lowerBetter?: boolean }) {
  const diff = b - a;
  const same = Math.abs(diff) < 10 ** -(d + 1);
  const worse = lowerBetter ? diff > 0 : false;
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd data-testid={`metric-${label}`} className="num mt-s1 font-mono text-lg text-ink">
        <span data-testid="value">{b.toFixed(d)}</span>
        {!same ? <span className={cn("ml-s2 text-xs", worse ? "text-drift" : "text-muted")}>{diff > 0 ? "+" : "−"}{Math.abs(diff).toFixed(d)}</span> : null}
      </dd>
      {note ? <dd className="text-2xs text-muted">{note}</dd> : null}
    </div>
  );
}
