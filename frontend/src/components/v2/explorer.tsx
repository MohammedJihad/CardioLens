"use client";

import * as React from "react";
import { contributions, percentileOf, score, shiftOdds, type Profile } from "@/lib/v2/engine";
import { LR, type TierKey } from "@/lib/v2/model";
import { FEATURE_LABEL, FEATURE_UNIT } from "@/lib/v2/format";
import { Segmented } from "./ui";
import { cn } from "@/lib/utils";

type Field = { key: keyof Profile; label: string; unit?: string; min: number; max: number; step: number; soft: [number, number] };

const CONT: Field[] = [
  { key: "age", label: "Age", unit: "years", min: 40, max: 79, step: 1, soft: [40, 79] },
  { key: "sbp", label: "Systolic blood pressure", unit: "mmHg", min: 70, max: 240, step: 1, soft: [90, 200] },
  { key: "bmi", label: "Body-mass index", unit: "kg/m²", min: 14, max: 60, step: 0.1, soft: [17, 50] },
];
const LABS: Field[] = [
  { key: "total_chol", label: "Total cholesterol", unit: "mg/dL", min: 80, max: 420, step: 1, soft: [110, 340] },
  { key: "hdl", label: "HDL cholesterol", unit: "mg/dL", min: 10, max: 140, step: 1, soft: [20, 110] },
  { key: "hba1c", label: "HbA1c", unit: "%", min: 3.5, max: 15, step: 0.1, soft: [4.2, 11] },
];
const BIN: { key: keyof Profile; label: string; yes: string; no: string }[] = [
  { key: "male", label: "Sex", yes: "Male", no: "Female" },
  { key: "bp_med", label: "On blood-pressure medication", yes: "Yes", no: "No" },
  { key: "smoker", label: "Current smoker", yes: "Yes", no: "No" },
  { key: "diabetes", label: "Diagnosed diabetes", yes: "Yes", no: "No" },
];

const PRESETS: { id: string; label: string; note: string; p: Profile }[] = [
  { id: "a", label: "Pattern A", note: "45 · female · no risk factors", p: { age: 45, male: 0, sbp: 116, bmi: 24.5, bp_med: 0, smoker: 0, diabetes: 0, total_chol: 190, hdl: 62, hba1c: 5.3 } },
  { id: "b", label: "Pattern B", note: "58 · male · smoker", p: { age: 58, male: 1, sbp: 138, bmi: 29, bp_med: 0, smoker: 1, diabetes: 0, total_chol: 225, hdl: 42, hba1c: 5.7 } },
  { id: "c", label: "Pattern C", note: "68 · female · treated BP, diabetes", p: { age: 68, male: 0, sbp: 146, bmi: 31.5, bp_med: 1, smoker: 0, diabetes: 1, total_chol: 205, hdl: 48, hba1c: 7.4 } },
  { id: "d", label: "Pattern D", note: "76 · male · several factors", p: { age: 76, male: 1, sbp: 162, bmi: 27, bp_med: 1, smoker: 1, diabetes: 1, total_chol: 240, hdl: 38, hba1c: 7.9 } },
];


function pctStr(p: number) {
  if (p < 0.001) return "<0.1%";
  return `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
}
function ordinal(n: number) {
  const r = Math.round(n);
  const s = ["th", "st", "nd", "rd"], v = r % 100;
  return r + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function Explorer({ eraOddsRatio, laterEraOE }: { eraOddsRatio: number; laterEraOE: number }) {
  const [tier, setTier] = React.useState<TierKey>("tier0_office");
  const [p, setP] = React.useState<Profile>(PRESETS[1].p);
  const [pinned, setPinned] = React.useState<{ name: string; p: Profile; tier: TierKey }[]>([]);
  const m = LR.tiers[tier];

  const reference: Profile = React.useMemo(() => {
    const r: Profile = { male: 0, bp_med: 0, smoker: 0, diabetes: 0 };
    m.continuous.forEach((f, i) => { (r as Record<string, number>)[f] = m.scaler_mean[i]; });
    return r;
  }, [m]);

  const s = score(m, p);
  const c = contributions(m, p, reference);
  const pctAll = percentileOf(s.probability, m.reference_population.percentiles);
  const age = p.age ?? 60;
  const band = age < 50 ? "40-49" : age < 60 ? "50-59" : age < 70 ? "60-69" : "70-79";
  const pctBand = percentileOf(s.probability, m.reference_population.by_age_band[band].percentiles);
  const fields = tier === "tier1_labs" ? [...CONT, ...LABS] : CONT;
  const outOfRange = fields.filter((f) => {
    const v = p[f.key];
    return v != null && (v < f.soft[0] || v > f.soft[1]);
  });

  const set = (k: keyof Profile, v: number | null) => setP((prev) => ({ ...prev, [k]: v }));
  const items = [...c.items].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const maxAbs = Math.max(0.5, ...items.map((i) => Math.abs(i.delta)));

  return (
    <div className="grid gap-s6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      {/* ------------------------------------------------------------ Inputs */}
      <form className="figure h-fit p-s5 lg:sticky lg:top-[84px]" aria-label="Research-style input pattern" onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-wrap items-center justify-between gap-s3">
          <p className="kicker">Input pattern</p>
          <Segmented label="Model tier" value={tier} onChange={setTier}
            options={[{ value: "tier0_office", label: "Office (primary)" }, { value: "tier1_labs", label: "+ labs" }]} />
        </div>
        <fieldset className="mt-s4">
          <legend className="sr-only">Presets</legend>
          <div className="grid grid-cols-2 gap-s2">
            {PRESETS.map((pr) => (
              <button key={pr.id} type="button" onClick={() => setP(pr.p)}
                className="rounded-sm border border-border bg-subtle px-s3 py-s2 text-left transition-colors hover:border-border-strong">
                <span className="block text-sm font-semibold text-ink">{pr.label}</span>
                <span className="block text-2xs text-muted">{pr.note}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-s5 space-y-s4">
          {fields.map((f) => <ContinuousInput key={f.key} f={f} value={p[f.key] ?? null} onChange={(v) => set(f.key, v)} />)}
        </div>
        <div className="mt-s5 space-y-s3">
          {BIN.map((b) => (
            <div key={b.key} className="flex flex-wrap items-center justify-between gap-s2">
              <span className="text-sm text-ink" id={`lbl-${b.key}`}>{b.label}</span>
              <Segmented label={b.label} value={p[b.key] == null ? "na" : String(p[b.key])}
                onChange={(v) => set(b.key, v === "na" ? null : Number(v))}
                options={[{ value: "0", label: b.no }, { value: "1", label: b.yes }, ...(b.key === "male" ? [] : [{ value: "na", label: "Unknown" }])]} />
            </div>
          ))}
        </div>
        <p className="mt-s5 text-2xs leading-relaxed text-muted">
          Computed on this device. Nothing you enter is sent, stored or logged. &ldquo;Unknown&rdquo; is filled the way the model was
          trained (median or most common value, plus a missing-value flag).
        </p>
      </form>

      {/* Mobile: keep the score in view while inputs are edited (decorative duplicate). */}
      <div aria-hidden="true" className="fixed inset-x-0 bottom-0 z-sticky flex items-center justify-between gap-s3 border-t border-border bg-[color-mix(in_srgb,var(--bg-surface)_92%,transparent)] px-s5 py-s2 backdrop-blur lg:hidden">
        <span className="kicker">Model score</span>
        <span className="num font-display text-2xl text-ink">{pctStr(s.probability)}</span>
        <span className="num font-mono text-2xs text-muted">{ordinal(pctAll)} pct</span>
      </div>

      {/* ------------------------------------------------------------ Output */}
      <div className="space-y-s5" aria-live="polite">
        <div className="figure overflow-hidden">
          <div className="grid gap-s5 p-s5 md:grid-cols-[1.1fr_1fr] md:p-s6">
            <div>
              <p className="kicker">Model score · 10-year cardiovascular death</p>
              <p className="num mt-s3 font-display text-[3.75rem] leading-none tracking-tight text-ink">{pctStr(s.probability)}</p>
              <p className="mt-s3 max-w-[38ch] text-sm leading-relaxed text-muted">
                Model-estimated probability on research data: among US adults aged 40–79 without prior cardiovascular disease,
                surveyed 1999–2008, about {Math.max(1, Math.round(s.probability * 1000))} in 1,000 with this input pattern died of a
                cardiovascular cause within 10 years — according to the model.
              </p>
            </div>
            <div className="space-y-s4">
              <PercentileBar label="vs all 1999–2008 research participants" value={pctAll} />
              <PercentileBar label={`vs participants aged ${band.replace("-", "–")}`} value={pctBand} />
              <p className="text-xs leading-relaxed text-muted">
                This pattern scores higher than about <strong className="text-ink">{ordinal(pctAll)}</strong> percentile overall and the{" "}
                <strong className="text-ink">{ordinal(pctBand)}</strong> percentile in its age band. Ranking is what this model
                carries across eras best.
              </p>
            </div>
          </div>
          <div className="border-t border-border bg-subtle px-s5 py-s4 md:px-s6">
            <p className="kicker">Era lens · illustration, not a prediction</p>
            <div className="mt-s3 grid gap-s3 sm:grid-cols-3">
              <EraCell era="1988–1994" value={shiftOdds(s.probability, eraOddsRatio)} note={`NHANES III level: odds ×${eraOddsRatio.toFixed(2)} (measured drift)`} />
              <EraCell era="1999–2008" value={s.probability} note="the level this model is anchored to" active />
              <EraCell era="2009–2010" value={null} note={`observed/expected ${laterEraOE.toFixed(2)} on a 9-year horizon — lower level, not quantified as an odds shift`} />
            </div>
          </div>
          {outOfRange.length || s.imputed.length ? (
            <div className="border-t border-border px-s5 py-s3 text-xs text-muted md:px-s6">
              {outOfRange.length ? <p>Outside the bulk of the training data: {outOfRange.map((f) => f.label.toLowerCase()).join(", ")}. The model extrapolates linearly here — treat the score with extra caution.</p> : null}
              {s.imputed.length ? <p className="mt-s1">Filled as unknown: {s.imputed.map((k) => FEATURE_LABEL[k].toLowerCase()).join(", ")}.</p> : null}
            </div>
          ) : null}
        </div>

        {/* Contributions */}
        <div className="figure p-s5 md:p-s6">
          <div className="flex flex-wrap items-baseline justify-between gap-s3">
            <p className="kicker">Model-based explanation · log-odds vs a reference pattern</p>
            <p className="font-mono text-2xs text-muted">reference {pctStr(c.referenceProbability)} → this pattern {pctStr(c.probability)}</p>
          </div>
          <p className="mt-s2 max-w-[70ch] text-sm text-muted">
            Within this model, these inputs pushed the score up or down relative to a reference pattern (average age, blood
            pressure and BMI of the 1999–2008 participants; female; no medication, smoking or diabetes). Bars add up exactly to the
            difference. They are associations learned from data — not causes.
          </p>
          <ul className="mt-s5 space-y-s2">
            {items.map((it) => {
              const w = (Math.abs(it.delta) / maxAbs) * 50;
              const up = it.delta >= 0;
              return (
                <li key={it.feature} className="grid grid-cols-[minmax(0,13.5rem)_1fr_4.5rem] items-center gap-s3 text-sm">
                  <span className="text-ink leading-tight">{FEATURE_LABEL[it.feature]}</span>
                  <span className="relative h-[18px]" aria-hidden="true">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
                    <span className={cn("absolute top-[3px] h-[12px] rounded-[3px] transition-all duration-base ease-standard", up ? "bg-[var(--c-amber)]" : "bg-accent")}
                      style={up ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
                  </span>
                  <span className="num text-right font-mono text-xs text-ink">
                    {it.delta >= 0 ? "+" : "−"}{Math.abs(it.delta).toFixed(2)}
                    <span className="sr-only"> log-odds, {up ? "pushed the score up" : "pushed the score down"}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-s3 flex justify-between font-mono text-2xs text-muted"><span>← pushed down</span><span>pushed up →</span></div>
        </div>

        {/* Compare */}
        <div className="figure p-s5 md:p-s6">
          <div className="flex flex-wrap items-center justify-between gap-s3">
            <p className="kicker">Compare patterns</p>
            <div className="flex gap-s2">
              <button type="button" disabled={pinned.length >= 4}
                onClick={() => setPinned((x) => [...x, { name: `Pattern ${x.length + 1}`, p, tier }])}
                className="min-h-[36px] rounded-sm border border-border bg-surface px-s3 text-sm text-ink hover:bg-subtle disabled:opacity-50">
                Pin current pattern
              </button>
              {pinned.length ? (
                <button type="button" onClick={() => setPinned([])} className="min-h-[36px] rounded-sm px-s3 text-sm text-muted hover:text-ink">Clear</button>
              ) : null}
            </div>
          </div>
          {pinned.length ? (
            <div className="mt-s4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">Pinned input patterns and their model scores</caption>
                <thead>
                  <tr className="text-left font-mono text-2xs uppercase tracking-wide text-muted">
                    <th scope="col" className="py-s2 pr-s3 font-medium">Pattern</th>
                    <th scope="col" className="py-s2 pr-s3 font-medium">Inputs</th>
                    <th scope="col" className="py-s2 pr-s3 text-right font-medium">Score</th>
                    <th scope="col" className="py-s2 text-right font-medium">Percentile</th>
                  </tr>
                </thead>
                <tbody>
                  {pinned.map((x) => {
                    const mm = LR.tiers[x.tier];
                    const sc = score(mm, x.p).probability;
                    return (
                      <tr key={x.name} className="border-t border-border">
                        <th scope="row" className="py-s2 pr-s3 text-left font-normal text-ink">{x.name}<span className="block font-mono text-2xs text-muted">{x.tier === "tier0_office" ? "office" : "+ labs"}</span></th>
                        <td className="py-s2 pr-s3 text-xs text-muted">{describe(x.p, x.tier)}</td>
                        <td className="num py-s2 pr-s3 text-right font-mono text-ink">{pctStr(sc)}</td>
                        <td className="num py-s2 text-right font-mono text-ink">{ordinal(percentileOf(sc, mm.reference_population.percentiles))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-s3 text-sm text-muted">Pin up to four patterns to compare their scores side by side. Pins live only in this tab.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function describe(p: Profile, tier: TierKey) {
  const parts = [
    `${p.age ?? "?"} y`, p.male === 1 ? "male" : "female",
    p.sbp != null ? `SBP ${p.sbp}` : "SBP ?", p.bmi != null ? `BMI ${p.bmi}` : "BMI ?",
    p.bp_med === 1 ? "BP meds" : null, p.smoker === 1 ? "smoker" : null, p.diabetes === 1 ? "diabetes" : null,
  ];
  if (tier === "tier1_labs") parts.push(`TC ${p.total_chol ?? "?"}`, `HDL ${p.hdl ?? "?"}`, `HbA1c ${p.hba1c ?? "?"}`);
  return parts.filter(Boolean).join(" · ");
}

function ContinuousInput({ f, value, onChange }: { f: Field; value: number | null; onChange: (v: number | null) => void }) {
  const id = `in-${f.key}`;
  const unknown = value == null;
  const [draft, setDraft] = React.useState<string>(value == null ? "" : String(value));
  React.useEffect(() => { setDraft(value == null ? "" : String(value)); }, [value]);
  const required = f.key === "age";
  const commit = (txt: string) => {
    const v = Number(txt);
    if (txt.trim() === "" || Number.isNaN(v)) { setDraft(value == null ? "" : String(value)); return; }
    onChange(Math.min(f.max, Math.max(f.min, v)));
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-s2">
        <label htmlFor={id} className="text-sm text-ink">{f.label} <span className="text-2xs text-muted">{f.unit ?? FEATURE_UNIT[f.key as string]}</span></label>
        <div className="flex items-center gap-s2">
          {!required ? (
            <label className="flex items-center gap-s1 text-2xs text-muted">
              <input type="checkbox" checked={unknown} aria-label={`${f.label}: unknown`} className="h-4 w-4 accent-[var(--accent)]"
                onChange={(e) => onChange(e.target.checked ? null : Math.round(((f.soft[0] + f.soft[1]) / 2) / f.step) * f.step)} />
              unknown
            </label>
          ) : null}
          <input id={id} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step} disabled={unknown}
            value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") commit((e.target as HTMLInputElement).value); }}
            className="num h-9 w-[5.5rem] rounded-sm border border-border bg-bg px-s2 text-right font-mono text-sm text-ink disabled:opacity-40" />
        </div>
      </div>
      <input type="range" className="cl-range mt-s1" min={f.min} max={f.max} step={f.step} disabled={unknown}
        aria-label={`${f.label} slider`} value={value ?? f.soft[0]} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function PercentileBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-2xs text-muted"><span>{label}</span><span className="num font-mono text-ink">{ordinal(value)}</span></div>
      <div className="relative mt-s2 h-[8px] rounded-full bg-subtle ring-1 ring-inset ring-border" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_55%,transparent)] transition-[width] duration-base ease-standard" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
        {[25, 50, 75].map((t) => <span key={t} className="absolute -bottom-[3px] h-[14px] w-px bg-border-strong" style={{ left: `${t}%` }} />)}
        <span className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-ink shadow-md transition-[left] duration-base ease-standard"
          style={{ left: `${Math.min(99.5, Math.max(0.5, value))}%` }} />
      </div>
    </div>
  );
}

function EraCell({ era, value, note, active }: { era: string; value: number | null; note: string; active?: boolean }) {
  return (
    <div className={cn("rounded-sm border px-s3 py-s2", active ? "border-border-strong bg-surface" : "border-border")}>
      <p className="font-mono text-2xs text-muted">{era}</p>
      <p className="num font-display text-xl text-ink">{value == null ? "lower" : pctStr(value)}</p>
      <p className="text-2xs leading-snug text-muted">{note}</p>
    </div>
  );
}
