import type { Metadata } from "next";
import { ModelStudio, type StudioData } from "@/components/v2/model-studio";
import { DataTable, ForestPlot, type ForestRow } from "@/components/v2/charts";
import { Caveat, Finding, PageHeader, Panel, Section } from "@/components/v2/ui";
import { MODEL_LABEL, MODEL_ORDER, blob, f3, int, r2Row, studies, temporalRow, type Metrics } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Model comparison",
  description: "Logistic regression, spline LR, random forest, XGBoost, LightGBM and CatBoost compared under a pre-registered selection rule, with confidence intervals.",
};

const KEYS = ["roc_auc", "log_loss", "brier", "cal_slope", "o_e"] as const;
function toStudio(m: Metrics | undefined) {
  const out: Record<string, { value: number; lo?: number; hi?: number }> = {};
  if (!m) return out;
  for (const k of KEYS) {
    const ci = (m as Record<string, unknown>)[`${k}_ci`] as [number, number] | undefined;
    out[k] = { value: m[k] as number, lo: ci?.[0], hi: ci?.[1] };
  }
  return out;
}

export default function ModelsPage() {
  const a = studies.study_a;
  const tiers = ["tier0_office", "tier1_labs"];
  const data: StudioData = { temporal: {}, nhanes3: {}, nhanes0910: {} };
  for (const t of tiers) {
    data.temporal[t] = {}; data.nhanes3[t] = {}; data.nhanes0910[t] = {};
    for (const m of MODEL_ORDER) {
      data.temporal[t][m] = toStudio(temporalRow(m, t));
      data.nhanes3[t][m] = toStudio(r2Row("nhanes3", m, t));
      data.nhanes0910[t][m] = toStudio(r2Row("nhanes_2009_2010", m, t));
    }
  }
  const selected = { tier0_office: a.selection.tier0_office.selected, tier1_labs: a.selection.tier1_labs.selected };

  const cvRows = (t: string) => {
    const sel = a.selection[t];
    const best = sel.table.find((r: { model: string }) => r.model === sel.best_by_log_loss);
    return MODEL_ORDER.map((m) => {
      const r = sel.table.find((x: { model: string }) => x.model === m);
      const within = sel.within_1se.includes(m);
      return [
        <span key={m}>{MODEL_LABEL[m]}{m === sel.selected ? <span className="ml-s2 rounded-full bg-subtle px-s2 font-mono text-2xs text-accent-text">selected</span> : null}</span>,
        r.ll.toFixed(4), r.ll_se.toFixed(4), (r.ll - best.ll).toFixed(4), within ? "yes" : "no", f3(r.auc), r.slope.toFixed(2), r.o_e.toFixed(2),
      ];
    });
  };

  // Point = observed AUC difference; interval = paired bootstrap 95% CI from the result file.
  const deltaRows = (source: Record<string, { delta_auc_vs_logreg: [number, number] }>, keyFmt: (m: string) => string,
    auc: (m: string) => number | undefined): ForestRow[] =>
    MODEL_ORDER.filter((m) => m !== "logreg").map((m) => {
      const d = source[keyFmt(m)]?.delta_auc_vs_logreg;
      const pt = (auc(m) ?? NaN) - (auc("logreg") ?? NaN);
      return { label: MODEL_LABEL[m], value: pt, lo: d?.[0], hi: d?.[1], tone: d && d[0] > 0 ? "drift" : "primary" } as ForestRow;
    }).filter((r) => !Number.isNaN(r.value));

  const tvDelta = deltaRows(a.vs_logreg, (m) => `${m}|tier0_office`, (m) => temporalRow(m, "tier0_office")?.roc_auc);
  const n3Delta = deltaRows(studies.r2.cohorts.nhanes3.paired_vs_logreg, (m) => `${m}__tier0_office__all`,
    (m) => r2Row("nhanes3", m, "tier0_office")?.roc_auc);
  const ss = a.sample_size["riley_criterion1_shrinkage_0.9"];

  return (
    <>
      <PageHeader kicker="Lab · model comparison" title="Six model families, one rule written before the data."
        lede={<>Every family was tuned on {int(a.n_dev)} development participants (1999–2004) with {a.cv_repeats}×5 cross-validation, then chosen by a selection rule frozen in the protocol — and only then evaluated, once, on later and earlier eras.</>}
        sources={[
          { label: "PROTOCOL.md", href: blob("research/cardiolens2/PROTOCOL.md") },
          { label: "study_a_results.json", href: blob("research/cardiolens2/results/study_a_results.json") },
          { label: "r2_results.json", href: blob("research/cardiolens2/results/r2_results.json") },
          { label: "study_a_nhanes.py", href: blob("research/cardiolens2/experiments/study_a_nhanes.py") },
        ]} />

      <Section kicker="Compare" title="Pick an era, a feature tier and a metric."
        intro={<p>Point estimates with 95% bootstrap intervals. The highlighted row is the model the pre-registered rule selected on development data — it was not re-chosen after seeing these validation results.</p>}>
        <ModelStudio data={data} selected={selected} />
      </Section>

      <Section kicker="The selection rule" title="Why logistic regression — in five pre-registered steps.">
        <div className="grid gap-s7">
          <ol className="grid gap-s5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Same folds for everyone", `Repeated stratified 5-fold CV (${a.cv_repeats} repeats) on development data only, identical outer folds for every family.`],
              ["Judge probabilities first", "Primary criterion: mean cross-validated log loss — it rewards honest probabilities, not just ranking."],
              ["One standard error", "Every model within one SE of the best log loss is treated as statistically tied."],
              ["Prefer the simplest", "Among the tied models choose by simplicity: LR < spline LR < CatBoost < LightGBM < XGBoost < random forest."],
              ["Calibration gate", "The pick must have CV calibration slope in 0.8–1.2 and O/E in 0.8–1.25; otherwise the next model is examined."],
            ].map(([t, d], i) => (
              <li key={t} className="border-t border-border pt-s3">
                <span className="num font-mono text-sm text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-s1 block text-sm font-semibold text-ink">{t}</span><span className="mt-s1 block text-sm text-muted">{d}</span>
              </li>
            ))}
          </ol>
          <div className="grid gap-s5 xl:grid-cols-2">
            {tiers.map((t) => (
              <div key={t}>
                <p className="kicker mb-s2">{t === "tier0_office" ? "Office tier" : "Office + labs tier"} · development CV (mean over 25 folds)</p>
                <DataTable caption={`Cross-validated selection table, ${t}`}
                  head={["Model", "Log loss", "SE", "Δ vs best", "Within 1 SE", "AUC", "Slope", "O/E"]} rows={cvRows(t)} />
              </div>
            ))}
          </div>
          <Caveat>Rule outcome in both tiers: {a.selection.tier0_office.reason}.</Caveat>
        </div>
      </Section>

      <Section kicker="Paired differences" title="Did any flexible model beat logistic regression?"
        intro={<p>Paired bootstrap 95% intervals for the AUC difference versus LR on the same people (office tier). Intervals crossing zero mean no detectable advantage.</p>}>
        <div className="grid gap-s5 lg:grid-cols-2">
          <Panel title="Temporal validation 2005–08 (Study A)" note="No family's interval excludes zero: no detectable advantage over LR.">
            <ForestPlot rows={tvDelta} domain={[-0.04, 0.04]} reference={0} title="AUC difference vs LR, temporal validation" format="signed3" labelWidth={150} />
          </Panel>
          <Panel title="NHANES III 1988–94 (R2)" note="Here spline LR and CatBoost were ahead by about 0.01 AUC (intervals just above zero). The rule was fixed beforehand, so LR stays primary; spline LR is logged as a candidate for a future pre-registered comparison.">
            <ForestPlot rows={n3Delta} domain={[-0.04, 0.04]} reference={0} title="AUC difference vs LR, NHANES III" format="signed3" labelWidth={150} />
          </Panel>
        </div>
        <div className="mt-s6 grid gap-s5 md:grid-cols-2">
          <Finding label="Why simplicity wins here">
            With {a.events_dev} events in development, the data support few parameters: Riley&apos;s criterion needs about{" "}
            {int(ss.tier0_office.n_required)} participants for the office model and {int(ss.tier0_office.n_available)} were available.
            A transparent model also runs in the browser, exposes every coefficient and can be audited line by line.
          </Finding>
          <Finding label="What would change the decision">
            A flexible model would need to beat LR beyond one standard error on development data <em>and</em> pass the calibration gate.
            The small NHANES III advantage is a finding to test under a new protocol, not a reason to swap models after the fact.
          </Finding>
        </div>
      </Section>

      <Section kicker="Study B · UCI four sites" title="Exercise-test and imaging features did not travel better."
        intro={<p>On the 920-patient UCI heart-disease data (the CardioLens 1.x world), leave-one-site-out validation compared pre-test features, exercise-test features and the full 13. Mean over held-out sites:</p>}>
        <DataTable caption="Study B leave-one-site-out summary"
          head={["Feature set · model", "Mean AUC", "Worst-site AUC", "Log loss", "Brier", "Cal. slope"]}
          rows={studies.study_b.summary.filter((r: { model: string }) => ["logreg", "xgboost", "catboost"].includes(r.model))
            .map((r: { tier: string; model: string; mean_auc: number; worst_site_auc: number; mean_log_loss: number; mean_brier: number; mean_cal_slope: number }) =>
              [`${r.tier.replace("_", "-")} · ${MODEL_LABEL[r.model]}`, f3(r.mean_auc), f3(r.worst_site_auc), f3(r.mean_log_loss), f3(r.mean_brier), r.mean_cal_slope.toFixed(2)])} />
        <div className="mt-s4"><Caveat>Cohorts of 123–303 patients from 1981–1987; these numbers are about feature availability and transportability, not about a usable model. Source: <a href={blob("research/cardiolens2/results/study_b_results.json")}>study_b_results.json</a>.</Caveat></div>
      </Section>
    </>
  );
}
