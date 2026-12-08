import type { Metadata } from "next";
import { Tabs } from "@/components/v2/tabs";
import { DataTable, ForestPlot, type ForestRow } from "@/components/v2/charts";
import { Caveat, Finding, PageHeader, Panel, Section } from "@/components/v2/ui";
import { blob, ci, f2, f3, int, r2Row, studies, temporalRow, type Subgroup } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Fairness & robustness",
  description: "Subgroup discrimination and calibration by sex, age band and race/ethnicity with sample sizes and confidence intervals, plus robustness checks.",
};

const nice = (k: string) => k.replace("sex=", "").replace("age_band=", "Age ").replace("race_ethnicity=", "").replace(/^(\w)/, (m) => m.toUpperCase());

function aucRows(subs: Record<string, Subgroup>): ForestRow[] {
  return Object.entries(subs).filter(([, v]) => v.roc_auc !== undefined).map(([k, v]) => ({
    label: nice(k), sub: `n=${int(v.n)} · ${v.events} events`, value: v.roc_auc!, lo: v.roc_auc_ci?.[0], hi: v.roc_auc_ci?.[1],
    tone: v.events < 20 ? "muted" : "primary",
  }));
}
function oeRows(subs: Record<string, Subgroup>, key: "o_e" | "o_e_recalibrated"): ForestRow[] {
  return Object.entries(subs).filter(([, v]) => v[key] !== undefined).map(([k, v]) => {
    const val = v[key]!;
    return { label: nice(k), sub: `${v.events} events`, value: val,
      tone: v.events < 20 ? "muted" : val < 0.67 || val > 1.5 ? "drift" : "accent" } as ForestRow;
  });
}

export default function FairnessPage() {
  const a = studies.study_a;
  const n3 = studies.r2.cohorts.nhanes3;
  const subA: Record<string, Subgroup> = a.subgroups["logreg|tier1_labs"];
  const subR: Record<string, Subgroup> = n3.subgroups_primary;
  const small = Object.entries(subR).filter(([, v]) => v.events < 20).map(([k]) => nice(k));
  const prim = r2Row("nhanes3", "logreg", "tier0_office")!;
  const cc = n3.complete_case_primary;
  const sw = n3.survey_weighted_primary;
  const dev = r2Row("nhanes3", "logreg", "tier0_office", "devonly")!;
  const t1 = r2Row("nhanes3", "logreg", "tier1_labs")!;
  const ccA = a.complete_case[0].raw;
  const lrA = temporalRow("logreg", "tier1_labs")!;

  return (
    <>
      <PageHeader kicker="Lab · fairness & robustness" title="Who does the model serve less well — and how sure are we?"
        lede={<>Subgroup results with their sample sizes and 95% intervals. Small groups have wide intervals; a point estimate alone would overstate what we know. Race/ethnicity is used only to audit the model — it is never an input.</>}
        sources={[
          { label: "study_a_results.json · subgroups", href: blob("research/cardiolens2/results/study_a_results.json") },
          { label: "r2_results.json · subgroups_primary", href: blob("research/cardiolens2/results/r2_results.json") },
        ]} />

      <Section kicker="Subgroups" title="Discrimination and calibration by group.">
        <Tabs label="Evaluation setting" labels={["NHANES III · R2 (primary model)", "Temporal 2005–08 · Study A (LR + labs)"]}>
          <div className="grid gap-s5 xl:grid-cols-2">
            <Panel title="ROC-AUC within group · 95% bootstrap CI" note="Grey rows have fewer than 20 events — shown, not interpreted.">
              <ForestPlot rows={aucRows(subR)} domain={[0.5, 0.95]} reference={0.7} referenceLabel="0.70" title="Subgroup AUC, NHANES III" labelWidth={170} />
            </Panel>
            <Panel title="Observed / expected after era recalibration · gate G3 band 0.67–1.5" note={`Raw O/E is far above 1 in every group (the era drift); after one shared intercept update, the groups spread around 1.${small.length ? ` Not interpreted (fewer than 20 events): ${small.join(", ")}.` : ""}`}>
              <ForestPlot rows={oeRows(subR, "o_e_recalibrated")} domain={[0.5, 2]} log band={[0.67, 1.5]} reference={1} title="Subgroup O/E after recalibration, NHANES III" labelWidth={170} format="d2" />
            </Panel>
          </div>
          <div className="grid gap-s5 xl:grid-cols-2">
            <Panel title="ROC-AUC within group · 95% bootstrap CI">
              <ForestPlot rows={aucRows(subA)} domain={[0.5, 0.95]} reference={0.7} referenceLabel="0.70" title="Subgroup AUC, temporal validation" labelWidth={170} />
            </Panel>
            <Panel title="Observed / expected · no recalibration needed in this era">
              <ForestPlot rows={oeRows(subA, "o_e")} domain={[0.5, 2]} log band={[0.67, 1.5]} reference={1} title="Subgroup O/E, temporal validation" labelWidth={170} format="d2" />
            </Panel>
          </div>
        </Tabs>
        <div className="mt-s6 grid gap-s5 md:grid-cols-3">
          <Finding label="Repeated in two eras">
            Women&apos;s risk is under-estimated relative to men&apos;s: O/E {f2(subA["sex=female"].o_e)} vs {f2(subA["sex=male"].o_e)} in 2005–08,
            and {f2(subR["sex=female"].o_e_recalibrated)} vs {f2(subR["sex=male"].o_e_recalibrated)} after recalibration in 1988–94. Within the band, but consistent — it belongs on the model card.
          </Finding>
          <Finding label="Age does most of the work">
            Inside ages 60–79 the AUC falls to {f3(subA["age_band=60-79"].roc_auc)} (2005–08) and {f3(subR["age_band=60-79"].roc_auc)} (1988–94).
            The headline AUC is high partly because the cohort spans 40 years of age.
          </Finding>
          <Finding label="Uncertainty is part of the result">
            Groups with few events — for example &ldquo;Other&rdquo; in NHANES III with {subR["race_ethnicity=Other"]?.events} events — have intervals too wide to support any claim. They are displayed, never ranked.
          </Finding>
        </div>
      </Section>

      <Section kicker="Robustness" title="Does the result depend on choices we made?"
        intro={<p>Pre-registered sensitivity analyses. If the conclusion only held under one analytic choice, it would not be a conclusion.</p>}>
        <DataTable caption="Robustness checks for the primary model"
          head={["Check", "Setting", "n", "AUC (95% CI)", "O/E", "Slope"]}
          rows={[
            ["Primary analysis", "NHANES III", int(prim.n), `${f3(prim.roc_auc)} (${ci(prim.roc_auc_ci)})`, f2(prim.o_e), f2(prim.cal_slope)],
            ["Complete cases only (no imputation)", "NHANES III", int(cc.n), `${f3(cc.roc_auc)} (${ci(cc.roc_auc_ci)})`, f2(cc.o_e), f2(cc.cal_slope)],
            ["Survey-weighted (point estimate)", "NHANES III", int(sw.n_with_weight), f3(sw.weighted_roc_auc), f2(sw.weighted_o_e), "—"],
            ["Fit on 1999–2004 only", "NHANES III", int(dev.n), `${f3(dev.roc_auc)} (${ci(dev.roc_auc_ci)})`, f2(dev.o_e), f2(dev.cal_slope)],
            ["Add standard labs (tier 1)", "NHANES III", int(t1.n), `${f3(t1.roc_auc)} (${ci(t1.roc_auc_ci)})`, f2(t1.o_e), f2(t1.cal_slope)],
            ["Complete cases, LR + labs", "2005–08", int(ccA.n), `${f3(ccA.roc_auc)} (${ci(ccA.roc_auc_ci)})`, f2(ccA.o_e), f2(ccA.cal_slope)],
            ["LR + labs, all participants", "2005–08", int(lrA.n), `${f3(lrA.roc_auc)} (${ci(lrA.roc_auc_ci)})`, f2(lrA.o_e), f2(lrA.cal_slope)],
          ]} />
        <div className="mt-s4"><Caveat>Survey weights (WTPFEX6) describe the US population rather than the sample; design-based intervals were out of scope, so only point estimates are reported.</Caveat></div>
      </Section>
    </>
  );
}
