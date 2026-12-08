"use client";

import * as React from "react";
import { Legend, MiniHistogram } from "./charts";
import { Segmented } from "./ui";

export type HistSet = { key: string; label: string; color: string; hist: Record<string, { edges: number[]; counts: number[] }>; means: Record<string, number>; missing: Record<string, number> };

const VARS = [
  { value: "age", label: "Age", unit: "years" },
  { value: "sbp", label: "Systolic BP", unit: "mmHg" },
  { value: "bmi", label: "BMI", unit: "kg/m²" },
  { value: "total_chol", label: "Total chol.", unit: "mg/dL" },
  { value: "hdl", label: "HDL", unit: "mg/dL" },
  { value: "hba1c", label: "HbA1c", unit: "%" },
];

export function DistributionCompare({ sets }: { sets: HistSet[] }) {
  const [v, setV] = React.useState("sbp");
  const meta = VARS.find((x) => x.value === v)!;
  const edges = sets[0].hist[v].edges;
  return (
    <div className="figure p-s5 md:p-s6">
      <Segmented label="Variable" value={v} onChange={setV} options={VARS.map(({ value, label }) => ({ value, label }))} />
      <div className="mt-s5 grid gap-s6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <p className="kicker mb-s2">{meta.label} · share of participants per bin ({meta.unit})</p>
          <MiniHistogram height={220} edges={edges} title={`Distribution of ${meta.label} by cohort`}
            series={sets.map((s) => ({ label: s.label, color: s.color, counts: s.hist[v].counts }))} />
          <Legend items={sets.map((s) => ({ label: s.label, color: s.color }))} />
        </div>
        <div className="grid content-start gap-s3">
        <dl className="grid content-start gap-s3">
          {sets.map((s) => (
            <div key={s.key} className="flex items-baseline justify-between border-b border-border pb-s2">
              <dt className="flex items-center gap-s2 text-sm text-ink"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />{s.label}</dt>
              <dd className="num text-right font-mono text-sm text-ink">
                {s.means[v]?.toFixed(1)} <span className="text-2xs text-muted">mean · {s.missing[v]?.toFixed(1)}% missing</span>
              </dd>
            </div>
          ))}
        </dl>
          <p className="text-2xs leading-relaxed text-muted">Histograms are aggregated counts exported from the processed cohorts; values outside the plotted range are folded into the end bins. No record-level data is published.</p>
        </div>
      </div>
    </div>
  );
}
