"use client";

import * as React from "react";
import { ForestPlot, type ForestRow } from "./charts";
import { Segmented } from "./ui";
import { MODEL_LABEL } from "@/lib/v2/format";

export type StudioMetric = { value: number; lo?: number; hi?: number };
export type StudioData = Record<string /*setting*/, Record<string /*tier*/, Record<string /*model*/, Record<string /*metric*/, StudioMetric>>>>;

const METRICS = [
  { value: "roc_auc", label: "ROC-AUC", better: "higher = events ranked above non-events more often", domain: undefined as [number, number] | undefined, ref: undefined as number | undefined },
  { value: "log_loss", label: "Log loss", better: "lower = better probabilities (primary)", domain: undefined, ref: undefined },
  { value: "brier", label: "Brier", better: "lower = better probabilities", domain: undefined, ref: undefined },
  { value: "cal_slope", label: "Cal. slope", better: "1 = right spread; <1 over-confident", domain: [0.6, 1.5] as [number, number], ref: 1 },
  { value: "o_e", label: "Obs / exp", better: "1 = right overall level", domain: [0.5, 2] as [number, number], ref: 1 },
] as const;

const SETTINGS = [
  { value: "temporal", label: "Temporal 2005–08" },
  { value: "nhanes3", label: "NHANES III" },
  { value: "nhanes0910", label: "NHANES 2009–10" },
];

export function ModelStudio({ data, selected }: { data: StudioData; selected: Record<string, string> }) {
  const [setting, setSetting] = React.useState("temporal");
  const [tier, setTier] = React.useState("tier0_office");
  const [metric, setMetric] = React.useState<(typeof METRICS)[number]["value"]>("roc_auc");
  const m = METRICS.find((x) => x.value === metric)!;
  const models = data[setting][tier];
  const rows: ForestRow[] = Object.entries(models).map(([k, v]) => {
    const mv = v[metric];
    return {
      label: MODEL_LABEL[k] ?? k, value: mv?.value ?? NaN, lo: mv?.lo, hi: mv?.hi,
      emphasis: k === selected[tier], tone: (k === selected[tier] ? "accent" : "primary") as ForestRow["tone"],
      sub: k === selected[tier] ? "selected by the rule" : undefined,
    };
  }).filter((r) => !Number.isNaN(r.value));
  const vals = rows.flatMap((r) => [r.value, r.lo ?? r.value, r.hi ?? r.value]);
  const pad = (Math.max(...vals) - Math.min(...vals)) * 0.15 || 0.01;
  const domain: [number, number] = m.domain ?? [Math.max(0, Math.min(...vals) - pad), Math.max(...vals) + pad];
  const hasCi = rows.some((r) => r.lo !== undefined);
  return (
    <div className="figure p-s5 md:p-s6">
      <div className="flex flex-col gap-s3 xl:flex-row xl:items-center xl:justify-between">
        <Segmented label="Evaluation setting" value={setting} onChange={setSetting} options={SETTINGS} />
        <div className="flex flex-wrap gap-s3">
          <Segmented label="Feature tier" value={tier} onChange={setTier}
            options={[{ value: "tier0_office", label: "Office" }, { value: "tier1_labs", label: "+ labs" }]} />
        </div>
      </div>
      <div className="mt-s3">
        <Segmented label="Metric" value={metric} onChange={(v) => setMetric(v as typeof metric)} options={METRICS.map((x) => ({ value: x.value, label: x.label }))} />
      </div>
      <p className="mt-s4 text-sm text-muted"><span className="font-semibold text-ink">{m.label}:</span> {m.better}. {hasCi ? "Lines are 95% bootstrap intervals (1,000 resamples)." : "No interval was computed for this metric in this setting."}</p>
      <div className="mt-s4">
        <ForestPlot rows={rows} domain={domain} reference={m.ref} referenceLabel={m.ref ? "ideal" : undefined}
          log={metric === "o_e"} title={`${m.label} by model family, ${SETTINGS.find((s) => s.value === setting)!.label}`}
          format={metric === "o_e" || metric === "cal_slope" ? "d2" : "d3"} />
      </div>
    </div>
  );
}
