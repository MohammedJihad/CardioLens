import type { Metadata } from "next";
import { CalibrationSim, type Arm } from "@/components/v2/calibration-sim";
import { DataTable, ReliabilityChart } from "@/components/v2/charts";
import { Caveat, Finding, PageHeader, Panel, Section } from "@/components/v2/ui";
import { MODEL_LABEL, MODEL_ORDER, blob, calibrationBins, f2, f3, int, pct, studies, temporalRow } from "@/lib/v2/data";
import { reliability, transform } from "@/lib/v2/bin-metrics";

export const metadata: Metadata = {
  title: "Calibration lab",
  description: "Reliability curves, Brier score and log loss, the cost of class balancing, and an interactive over-confidence simulator — on real NHANES predictions.",
};

const pick = (k: string): Arm => ({ key: k, label: calibrationBins.arms[k].label.split(" · ").slice(1).join(" · ") || calibrationBins.arms[k].label, bins: calibrationBins.arms[k].bins });

export default function CalibrationPage() {
  const a = studies.study_a;
  const arms: Arm[] = [
    { ...pick("temporal_logreg_tier0"), label: "LR · 2005–08" },
    { ...pick("temporal_lightgbm_tier1"), label: "LightGBM · 2005–08" },
    { ...pick("nhanes3_primary_raw"), label: "LR · NHANES III" },
  ];
  const imb = (model: string) => a.imbalance_arms.find((r: { model: string; tier: string }) => r.model === model && r.tier === "tier1_labs").raw;
  const lr = temporalRow("logreg", "tier1_labs")!;
  const lgb = temporalRow("lightgbm", "tier1_labs")!;
  const lrb = imb("logreg_balanced"), lgbb = imb("lightgbm_balanced");
  const rel = (k: string) => reliability(transform(calibrationBins.arms[k].bins)).points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n }));

  return (
    <>
      <PageHeader kicker="Lab · calibration" title="When the model says 10%, does it mean 10%?"
        lede={<>Discrimination asks whether higher scores go to the people who had the outcome. Calibration asks whether the numbers themselves are right. A model can be excellent at the first and badly wrong at the second — and only the second makes a probability worth reading.</>}
        sources={[
          { label: "calibration-bins.json", href: blob("frontend/src/data/v2/calibration-bins.json") },
          { label: "study_a_results.json", href: blob("research/cardiolens2/results/study_a_results.json") },
          { label: "metrics.py", href: blob("research/cardiolens2/experiments/metrics.py") },
        ]} />

      <Section kicker="Simulator" title="Distort the predictions. Watch ranking survive and probabilities break."
        intro={<p>Start from real temporal-validation or NHANES III predictions, then stretch or shift them. ROC-AUC never moves — it only sees the order. Log loss, Brier and the reliability curve punish every distortion.</p>}>
        <CalibrationSim arms={arms} />
      </Section>

      <Section kicker="Class imbalance" title={`"Balancing" a ${pct(a.events_val / a.n_val)} outcome rewrites every probability.`}
        intro={<p>Re-weighting the rare class is a common reflex. It teaches the model a world in which half the people have the outcome. Ranking barely changes; the level of every prediction does.</p>}>
        <div className="grid gap-s5 lg:grid-cols-[1.2fr_1fr]">
          <Panel title="Reliability · temporal validation 2005–08 · office + labs" note="Balanced arms predict far above the observed rate in every decile; the unweighted models sit on the diagonal.">
            <ReliabilityChart title="Reliability of default versus class-balanced models" max={0.75}
              series={[
                { key: "lr", label: "LR, default", color: "var(--primary)", points: rel("temporal_logreg_tier1") },
                { key: "lrb", label: "LR, balanced weights", color: "var(--c-amber)", points: rel("temporal_logreg_balanced_tier1") },
                { key: "lgb", label: "LightGBM, default", color: "var(--accent)", dashed: true, points: rel("temporal_lightgbm_tier1") },
                { key: "lgbb", label: "LightGBM, balanced", color: "var(--c-coral)", dashed: true, points: rel("temporal_lightgbm_balanced_tier1") },
              ]} />
          </Panel>
          <div className="space-y-s4">
            <DataTable caption="Default versus balanced models, temporal validation"
              head={["Arm", "AUC", "Mean pred.", "O/E", "Log loss"]}
              rows={[
                ["LR, default", f3(lr.roc_auc), f3(lr.mean_pred), f2(lr.o_e), f3(lr.log_loss)],
                ["LR, balanced", f3(lrb.roc_auc), f3(lrb.mean_pred), f2(lrb.o_e), f3(lrb.log_loss)],
                ["LightGBM, default", f3(lgb.roc_auc), f3(lgb.mean_pred), f2(lgb.o_e), f3(lgb.log_loss)],
                ["LightGBM, balanced", f3(lgbb.roc_auc), f3(lgbb.mean_pred), f2(lgbb.o_e), f3(lgbb.log_loss)],
              ]} />
            <Finding label="The accuracy trap">
              At a 0.5 cut-off the default LR is &ldquo;{pct(lr.accuracy_at_0_5_for_reference_only, 2)} accurate&rdquo; — slightly <em>below</em> a model
              that predicts no event for everyone ({pct(1 - lr.prevalence!, 2)}). Accuracy is reported for completeness only and was never used for selection.
            </Finding>
            <Caveat>Observed rate in temporal validation: {f3(lr.prevalence)} ({int(lr.events)} of {int(lr.n)}).</Caveat>
          </div>
        </div>
      </Section>

      <Section kicker="Every family" title="Calibration of all six models on temporal validation."
        intro={<p>Raw probabilities, no recalibration. Slope below 1 means predictions too extreme (over-confident); O/E above 1 means too low on average. The maximum prediction shows how far a model is willing to go.</p>}>
        {(["tier0_office", "tier1_labs"] as const).map((t) => (
          <div key={t} className="mb-s5">
            <p className="kicker mb-s2">{t === "tier0_office" ? "Office measures" : "Office + labs"}</p>
            <DataTable caption={`Calibration metrics, ${t}`}
              head={["Model", "Log loss", "Brier", "Scaled Brier", "Slope", "O/E", "ECE", "Max pred.", "Share > 30%"]}
              rows={MODEL_ORDER.map((m) => {
                const r = temporalRow(m, t)!;
                return [MODEL_LABEL[m], f3(r.log_loss), r.brier.toFixed(4), f3(r.scaled_brier), f2(r.cal_slope), f2(r.o_e), r.ece!.toFixed(4), f2(r.max_pred), pct(r.share_pred_gt_0_3, 2)];
              })} />
          </div>
        ))}
        <Caveat>Scaled Brier = 1 − Brier / Brier of a constant model at the development prevalence. Values near 0.05 are typical for a rare outcome and modest predictors.</Caveat>
      </Section>
    </>
  );
}
