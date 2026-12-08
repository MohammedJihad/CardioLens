import type { Metadata } from "next";
import Link from "next/link";
import { EraDrift, type EraPoint } from "@/components/v2/era-drift";
import { DriftDial } from "@/components/v2/drift-dial";
import { DataTable, ReliabilityChart } from "@/components/v2/charts";
import { Caveat, Finding, PageHeader, Panel, Section } from "@/components/v2/ui";
import { blob, calibrationBins, ci, cohorts, eras, f2, f3, int, pct, studies } from "@/lib/v2/data";
import { reliability, transform } from "@/lib/v2/bin-metrics";
import { reports } from "@/data/reports";

export const metadata: Metadata = {
  title: "Transportability lab",
  description: "Why ROC-AUC held across 1988–2010 while absolute probabilities drifted: era shift, recalibration-in-the-large and the pre-registered R2 adoption gates.",
};

export default function TransportabilityPage() {
  const e = eras();
  const points: EraPoint[] = e.map((x) => ({
    key: x.key, label: x.label, cohort: x.cohort, role: x.role, horizon: x.horizon,
    auc: x.m.roc_auc, aucCi: x.m.roc_auc_ci!, oe: x.m.o_e, oeCi: x.m.o_e_ci, n: x.m.n!, events: x.m.events!,
  }));
  const n3 = studies.r2.cohorts.nhanes3;
  const rc = n3.recalibration_in_the_large.logreg__tier0_office__all;
  const g = n3.gates;
  const rel = (k: string) => reliability(transform(calibrationBins.arms[k].bins)).points.map((p) => ({ x: p.predicted, y: p.observed, n: p.n }));
  const ext = reports.external;
  const loso = studies.study_b.loso.filter((r: { model: string }) => r.model === "logreg");
  const sites = ["Cleveland", "Hungarian", "VA Long Beach", "Switzerland"];
  const C = [cohorts.nhanes3, cohorts.nhanes_1999_2008, cohorts.nhanes_2009_2010];

  return (
    <>
      <PageHeader kicker="Lab · transportability" title="Ranking travels. Probabilities are anchored to their era."
        lede={<>The same frozen model, applied to people surveyed in 1988–94, 2005–08 and 2009–10. Its ability to order people by risk barely moved. The overall level of risk it predicts did — because the world it learned from changed.</>}
        sources={[
          { label: "PROTOCOL_R2.md", href: blob("research/cardiolens2/PROTOCOL_R2.md") },
          { label: "r2_results.json", href: blob("research/cardiolens2/results/r2_results.json") },
          { label: "REPORT_R2_AR.md", href: blob("research/cardiolens2/REPORT_R2_AR.md") },
          { label: "r2_evaluate.py", href: blob("research/cardiolens2/experiments/r2_evaluate.py") },
        ]} />

      <Section kicker="Three eras" title="One model, three evaluations — each run once.">
        <div className="grid gap-s6 lg:grid-cols-[1.2fr_1fr]">
          <div className="figure p-s5"><EraDrift eras={points} /></div>
          <div>
            <DataTable caption="Primary model across eras"
              head={["Era", "AUC (95% CI)", "O/E (95% CI)", "Slope"]}
              rows={e.map((x) => [`${x.label} · ${x.role}`, `${f3(x.m.roc_auc)} (${ci(x.m.roc_auc_ci)})`, `${f2(x.m.o_e)} (${ci(x.m.o_e_ci, 2)})`, f2(x.m.cal_slope)])} />
            <div className="mt-s4 space-y-s2">
              <Caveat>2005–08 uses the model fitted on 1999–2004 (Study A temporal validation); the external eras use the same specification refitted on all 1999–2008 participants, frozen and hashed before any NHANES III file was downloaded.</Caveat>
              <Caveat>2009–10 has a 9-year horizon (follow-up ends in 2019), so an O/E somewhat below 1 is expected by construction; {f2(e[2].m.o_e)} is lower than the horizon alone explains, with only {e[2].m.events} events.</Caveat>
            </div>
          </div>
        </div>
      </Section>

      <Section kicker="Interactive" title="Turn the baseline and watch what ranking cannot see."
        intro={<p>NHANES III participants died of cardiovascular causes more often than a 1999–2008 model expects — the protocol predicted this in writing, because US cardiovascular mortality fell sharply between the early 1990s and the 2000s. Shift the baseline yourself.</p>}>
        <DriftDial bins={calibrationBins.arms.nhanes3_primary_raw.bins} measuredLogit={rc.full_sample_shift_logit} />
      </Section>

      <Section kicker="Dataset shift" title="Three different things changed between eras.">
        <div className="grid gap-s5 md:grid-cols-3">
          <Panel title="1 · Baseline risk">
            <p className="text-sm text-muted">Observed 10-year cardiovascular death: <strong className="text-ink">{pct(cohorts.nhanes3.event_rate)}</strong> in 1988–94 versus <strong className="text-ink">{pct(cohorts.nhanes_1999_2008.event_rate)}</strong> in 1999–2008 (and {pct(cohorts.nhanes_2009_2010.event_rate)} over 9 years in 2009–10). This is what moves O/E.</p>
          </Panel>
          <Panel title="2 · Who was surveyed">
            <DataTable caption="Predictor means by era" head={["Mean", "1988–94", "1999–08", "2009–10"]}
              rows={[["Age", "age"], ["Systolic BP", "sbp"], ["BMI", "bmi"], ["On BP meds", "bp_med"], ["Smoker", "smoker"], ["Diabetes", "diabetes"]]
                .map(([l, k]) => [l, ...C.map((c) => (["bp_med", "smoker", "diabetes"].includes(k) ? pct(c.means[k], 0) : c.means[k].toFixed(1)))])} className="[&_table]:min-w-0" />
          </Panel>
          <Panel title="3 · How it was measured">
            <p className="text-sm text-muted">NHANES III has no &ldquo;doctor told you had coronary disease or angina&rdquo; item, so its prior-CVD exclusion is narrower; causes of death before 1999 were coded in ICD-9 and harmonised by NCHS; 2009–10 follow-up is a year shorter. All declared in the protocol before the run.</p>
          </Panel>
        </div>
      </Section>

      <Section kicker="Recalibration in the large" title={`One intercept fixes the level: odds ×${f2(rc.era_drift_odds_ratio)}.`}
        intro={<p>Cross-fitted on two random halves of NHANES III (each half&apos;s shift estimated on the other), the two estimates agreed almost exactly ({rc.half_sample_shifts.map((v: number) => v.toFixed(3)).join(" and ")} on the log-odds scale). Slope stayed {f2(rc.metrics.cal_slope)}: the <em>shape</em> transferred, the level did not.</p>}>
        <div className="grid gap-s5 lg:grid-cols-[1.2fr_1fr]">
          <Panel title="NHANES III reliability · primary model">
            <ReliabilityChart max={0.22} title="NHANES III reliability before and after era recalibration"
              series={[
                { key: "raw", label: "as frozen", color: "var(--c-amber)", points: rel("nhanes3_primary_raw") },
                { key: "rc", label: "after cross-fitted intercept update", color: "var(--accent)", points: rel("nhanes3_primary_recal") },
              ]} />
          </Panel>
          <div>
            <p className="kicker mb-s2">Pre-registered adoption gates (NHANES III)</p>
            <DataTable caption="R2 adoption gates" head={["Gate", "Criterion", "Value", "Result"]}
              rows={[
                ["G1 discrimination", "AUC CI lower ≥ 0.70", f3(g.G1_auc_ci_lower.value), g.G1_auc_ci_lower.pass ? "pass" : "fail"],
                ["G2a calibration as-is", "O/E 0.80–1.25 and slope 0.80–1.20", `${f2(g.G2a_raw.o_e)} · ${f2(g.G2a_raw.slope)}`, g.G2a_raw.pass ? "pass" : "fail"],
                ["G2b after era recalibration", "fails on O/E only; slope 0.80–1.20", f2(g.G2b_after_era_recalibration.slope_crossfitted), g.G2b_after_era_recalibration.pass ? "pass" : "fail"],
                ["G3 fairness", "subgroups ≥ 20 events: O/E 0.67–1.5", Object.keys(g.G3_fairness.groups_outside_0_67_1_5_with_20plus_events).length ? "flagged" : "none outside", g.G3_fairness.requires_visible_warning ? "warn" : "pass"],
              ]} />
            <div className="mt-s4"><Finding label="Verdict, written before the run">{g.verdict}.</Finding></div>
          </div>
        </div>
      </Section>

      <Section kicker="R1 · the 1.x world" title="The same lesson, first seen on four 1980s hospitals."
        intro={<p>CardioLens 1.x (random forest, Cleveland) was tested on three other UCI sites after the encoding correction; Study B repeated the exercise with leave-one-site-out logistic regression. Ranking partly transferred; the level of the scores did not match any site&apos;s disease rate.</p>}>
        <div className="grid gap-s5 lg:grid-cols-2">
          <div>
            <p className="kicker mb-s2">CardioLens 1.x external validation (corrected)</p>
            <DataTable caption="Legacy model external validation"
              head={["Cohort", "n", "AUC (95% CI)", "Mean score", "Observed rate"]}
              rows={[ext.hungarian, ext.va, ext.switzerland].map((c) => [c.label, int(c.n), `${f3(c.roc_auc)} (${ci(c.roc_auc_ci)})`, f3(c.mean_score), f3(c.disease_rate)])} />
            <div className="mt-s2"><Caveat>Source: <a href={blob("reports/external_validation_metrics.csv")}>reports/external_validation_metrics.csv</a>. <Link href="/legacy/external">Legacy page →</Link></Caveat></div>
          </div>
          <div>
            <p className="kicker mb-s2">Study B · LR, leave-one-site-out</p>
            <DataTable caption="Study B held-out site AUC by feature set"
              head={["Held-out site", "Pre-test 7", "Exercise 11", "Full 13", "O/E (full)"]}
              rows={sites.map((s) => {
                const row = (t: string) => loso.find((r: { held_out_site: string; tier: string }) => r.held_out_site === s && r.tier === t);
                return [s, f3(row("pretest_7")?.roc_auc), f3(row("exercise_11")?.roc_auc), f3(row("full_13")?.roc_auc), f2(row("full_13")?.o_e)];
              })} />
          </div>
        </div>
      </Section>
    </>
  );
}
