import type { Metadata } from "next";
import { DataTable } from "@/components/v2/charts";
import { Caveat, PageHeader, Section } from "@/components/v2/ui";
import { LR } from "@/lib/v2/model";
import { blob, ci, cohorts, f2, f3, int, r2Row, studies, temporalRow, REPO } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Research library",
  description: "Model card, data card, protocols, reports, reproduction files, correction log and references for CardioLens 2.0 and the legacy 1.x model.",
};

type Doc = { title: string; path: string; kind: string; note: string };
const DOCS: { group: string; items: Doc[] }[] = [
  { group: "Protocols (frozen before data)", items: [
    { title: "Study A protocol", path: "research/cardiolens2/PROTOCOL.md", kind: "MD · SHA-256", note: "Questions, cohorts, models, metrics, selection rule; deviations log." },
    { title: "R2 external-validation protocol", path: "research/cardiolens2/PROTOCOL_R2.md", kind: "MD · SHA-256", note: "Frozen models, NHANES III and 2009–10 definitions, adoption gates." },
  ] },
  { group: "Reports", items: [
    { title: "CardioLens 2.0 research report (Arabic)", path: "research/cardiolens2/REPORT_AR.md", kind: "MD", note: "Datasets, Study A and B results, product direction, adoption plan." },
    { title: "R2 external validation report (Arabic)", path: "research/cardiolens2/REPORT_R2_AR.md", kind: "MD", note: "Gate-by-gate verdict, era drift, subgroups, limits." },
    { title: "Dataset survey", path: "research/cardiolens2/DATASETS.md", kind: "MD", note: "Candidate datasets, licences, why each was accepted or rejected." },
    { title: "Independent assessment of 1.x (Arabic)", path: "docs/audit/CardioLens_Independent_Assessment_AR.md", kind: "MD", note: "The audit that found the encoding bug and the clinical-circularity issue." },
    { title: "Project dossier 1.x (corrected)", path: "docs/final-dossier/CardioLens_Project_Dossier.pdf", kind: "PDF", note: "Original dossier with corrected numbers; the 2026-06 original is archived." },
  ] },
  { group: "Results (machine-readable)", items: [
    { title: "Study A results", path: "research/cardiolens2/results/study_a_results.json", kind: "JSON", note: "Selection tables, temporal validation, subgroups, imbalance arms." },
    { title: "R2 results", path: "research/cardiolens2/results/r2_results.json", kind: "JSON", note: "All frozen models on NHANES III and 2009–10, gates, recalibration." },
    { title: "Frozen models + manifest", path: "research/cardiolens2/results/r2_frozen_models/MANIFEST.json", kind: "JSON · joblib", note: "SHA-256 of every model evaluated in R2." },
    { title: "Study B results", path: "research/cardiolens2/results/study_b_results.json", kind: "JSON", note: "UCI leave-one-site-out by feature set." },
  ] },
  { group: "Reproduction", items: [
    { title: "REPRODUCE.md", path: "REPRODUCE.md", kind: "MD", note: "Step-by-step commands: environment, 1.x pipeline, 2.0 studies, website." },
    { title: "Site data export", path: "research/cardiolens2/export_site_data.py", kind: "PY", note: "The only path from result files to this website." },
    { title: "Browser ↔ Python parity test", path: "frontend/tests/v2-engine.test.mjs", kind: "JS", note: "403 cases, both tiers, tolerance 1e-9 (observed < 1e-12)." },
  ] },
  { group: "Corrections and integrity", items: [
    { title: "Correction record, Dec 2026", path: "docs/evolution/CORRECTION_2026-12.md", kind: "MD", note: "The UCI→training category mapping fix and its effect." },
    { title: "Integrity check", path: "docs/evolution/INTEGRITY_2026-12.md", kind: "MD", note: "What changed, what stayed byte-identical, where originals are archived." },
    { title: "Record-level provenance", path: "docs/evolution/provenance.json", kind: "JSON", note: "303/303 Cleveland rows matched to the UCI source." },
  ] },
];

const REFS = [
  "CDC/NCHS. National Health and Nutrition Examination Survey, 1988–2010. Hyattsville, MD.",
  "NCHS. 2019 Public-Use Linked Mortality Files and data dictionary.",
  "Janosi A, Steinbrunn W, Pfisterer M, Detrano R. Heart Disease [dataset]. UCI Machine Learning Repository, 1988. doi:10.24432/C52P4X.",
  "Detrano R, et al. Am J Cardiol 1989;64:304–310 (the four-site study behind the UCI data).",
  "Collins GS, et al. TRIPOD+AI statement. BMJ 2024;385:e078378.",
  "Riley RD, et al. Calculating the sample size required for developing a clinical prediction model. BMJ 2020;368:m441.",
  "Van Calster B, et al. Calibration: the Achilles heel of predictive analytics. BMC Med 2019;17:230.",
  "Christodoulou E, et al. No performance benefit of machine learning over logistic regression for clinical prediction models. J Clin Epidemiol 2019;110:12–22.",
  "Vickers AJ, Elkin EB. Decision curve analysis. Med Decis Making 2006;26:565–574.",
];

export default function LibraryPage() {
  const t0 = LR.tiers.tier0_office;
  const tv = temporalRow("logreg", "tier0_office")!;
  const n3 = r2Row("nhanes3", "logreg", "tier0_office")!;
  const n9 = r2Row("nhanes_2009_2010", "logreg", "tier0_office")!;
  const rc = studies.r2.cohorts.nhanes3.recalibration_in_the_large.logreg__tier0_office__all;
  const d = cohorts.nhanes_1999_2008;

  return (
    <>
      <PageHeader kicker="Research library" title="Everything needed to check our work."
        lede="Model and data cards, protocols, reports, machine-readable results, reproduction scripts, the correction log and references. Every link opens the file in the public repository."
        sources={[{ label: "GitHub repository", href: REPO }]} />

      <Section id="model-card" kicker="Model card" title="CardioLens 2.0 primary model.">
        <div className="grid gap-s6 lg:grid-cols-2">
          <dl className="space-y-s4 text-sm">
            {[
              ["Model", `L2-regularised logistic regression (C = ${t0.C}), seven inputs: age, sex, systolic blood pressure, blood-pressure medication, current smoking, diagnosed diabetes, BMI. Median/most-frequent imputation with missing-value flags; standardised continuous inputs.`],
              ["Task", LR.task + "."],
              ["Training data", `${int(LR.fitted_on.all_1999_2008.n)} participants (${LR.fitted_on.all_1999_2008.events} events), NHANES 1999–2008. Hyperparameters chosen on 1999–2004 only.`],
              ["Intended use", "Education and research communication: showing how a transparent risk model ranks research-style input patterns, and how calibration and transportability behave."],
              ["Out of scope", "Any choice about an individual's care, screening, triage or advice; people outside ages 40–79 or with prior cardiovascular disease; non-US populations; non-fatal events."],
              ["Version", `File ${t0.model_file}, SHA-256 ${t0.model_sha256.slice(0, 24)}…, frozen before external validation.`],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-s1 border-t border-border pt-s3 sm:grid-cols-[9rem_1fr]">
                <dt className="kicker pt-[2px]">{k}</dt><dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-s4">
            <DataTable caption="Model card performance" head={["Evaluation", "n / events", "AUC (95% CI)", "O/E", "Slope"]}
              rows={[
                ["Temporal 2005–08 (fit 1999–2004)", `${int(tv.n)} / ${tv.events}`, `${f3(tv.roc_auc)} (${ci(tv.roc_auc_ci)})`, f2(tv.o_e), f2(tv.cal_slope)],
                ["NHANES III 1988–94 (external)", `${int(n3.n)} / ${n3.events}`, `${f3(n3.roc_auc)} (${ci(n3.roc_auc_ci)})`, f2(n3.o_e), f2(n3.cal_slope)],
                ["NHANES 2009–10 (external, 9 y)", `${int(n9.n)} / ${n9.events}`, `${f3(n9.roc_auc)} (${ci(n9.roc_auc_ci)})`, f2(n9.o_e), f2(n9.cal_slope)],
              ]} />
            <ul className="space-y-s2 text-sm text-muted">
              <li><strong className="text-ink">Calibration:</strong> on target in its own era; absolute level shifts across eras (NHANES III odds ×{f2(rc.era_drift_odds_ratio)}).</li>
              <li><strong className="text-ink">Subgroups:</strong> women under-estimated relative to men in two eras; AUC about 0.69 within ages 60–79.</li>
              <li><strong className="text-ink">Explanations:</strong> model-based contributions on the log-odds scale; associations, not causes.</li>
              <li><strong className="text-ink">Status:</strong> adopted for ranking and relative risk under the pre-registered R2 gates; absolute risk shown only as anchored to 1999–2008.</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section id="data-card" kicker="Data card" title="NHANES 1999–2008 development cohort.">
        <div className="grid gap-s6 lg:grid-cols-2">
          <dl className="space-y-s4 text-sm">
            {[
              ["Source", "CDC/NCHS NHANES public-use files (US federal public domain) linked to the 2019 public-use mortality files."],
              ["Population", "Adults 40–79 at examination, eligible for mortality linkage, examined, with no self-reported coronary disease, angina, heart attack, heart failure or stroke."],
              ["Outcome", "Underlying cause of death heart disease (UCOD 001) or cerebrovascular (005) within 120 months; other deaths count as no event."],
              ["Split", "Development 1999–2004, temporal validation 2005–2008 (used once)."],
              ["Not used as input", "Race/ethnicity (audit only); survey weights (prediction, not prevalence)."],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-s1 border-t border-border pt-s3 sm:grid-cols-[9rem_1fr]">
                <dt className="kicker pt-[2px]">{k}</dt><dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <DataTable caption="Development cohort summary" head={["Measure", "Value"]}
            rows={[
              ["Participants", int(d.n)],
              ["Cardiovascular deaths within 10 years", `${int(d.events)} (${(d.event_rate * 100).toFixed(1)}%)`],
              ["Mean age", `${d.means.age.toFixed(1)} years`],
              ["Mean systolic BP", `${d.means.sbp.toFixed(1)} mmHg`],
              ["Male", `${(d.means.male * 100).toFixed(1)}%`],
              ["Current smokers", `${(d.means.smoker * 100).toFixed(1)}%`],
              ["Diagnosed diabetes", `${(d.means.diabetes * 100).toFixed(1)}%`],
              ["Highest missingness", `${Math.max(...Object.values(d.missing_pct as Record<string, number>)).toFixed(1)}% (labs)`],
            ]} />
        </div>
        <div className="mt-s4"><Caveat>The legacy 1.x model and data cards remain at <a href={blob("reports/model_card.md")}>reports/model_card.md</a> and <a href={blob("reports/data_card.md")}>reports/data_card.md</a>.</Caveat></div>
      </Section>

      <Section id="documents" kicker="Documents" title="Protocols, reports, results and reproduction.">
        <div className="grid gap-s6 lg:grid-cols-2">
          {DOCS.map((g) => (
            <div key={g.group}>
              <p className="kicker mb-s2">{g.group}</p>
              <ul className="divide-y divide-border rounded-md border border-border bg-surface">
                {g.items.map((it) => (
                  <li key={it.path}>
                    <a href={blob(it.path)} target="_blank" rel="noopener" className="flex items-start justify-between gap-s4 px-s4 py-s3 no-underline hover:bg-subtle">
                      <span>
                        <span className="block text-sm font-semibold text-ink">{it.title}</span>
                        <span className="block text-xs text-muted">{it.note}</span>
                        <span className="mt-[2px] block break-all font-mono text-2xs text-muted">{it.path}</span>
                      </span>
                      <span className="shrink-0 rounded-full border border-border px-s2 font-mono text-2xs text-muted">{it.kind}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="methodology" kicker="Methodology" title="How the studies were run.">
        <ol className="grid gap-s4 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Pre-registration", "Questions, cohorts, models, metrics and the selection rule were written and hashed before any data was downloaded; every later change is a logged deviation."],
            ["One look at validation data", "Temporal validation (2005–08) and each R2 cohort were evaluated once, after selection; a smoke test that touched validation outputs was deleted unopened and logged."],
            ["Probabilities first", "Log loss is the primary criterion; AUC, Brier, scaled Brier, calibration slope, O/E, ECE and net benefit are all reported; accuracy never selects."],
            ["Honest uncertainty", "1,000-sample bootstrap intervals; paired bootstrap for model differences; subgroups with fewer than 5 events are not estimated."],
            ["Frozen artefacts", "Models were serialised with SHA-256 before external data existed on disk; the evaluation script refuses to run if any hash differs."],
            ["Reproducible site", "Website numbers come only from result files via one export script; the browser model is tested against scikit-learn on every build."],
          ].map(([t, x]) => (
            <li key={t} className="border-t border-border pt-s3">
              <p className="text-sm font-semibold text-ink">{t}</p>
              <p className="mt-s1 text-sm leading-relaxed text-muted">{x}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="references" kicker="References" title="Sources cited.">
        <ol className="list-decimal space-y-s2 pl-s5 text-sm text-muted marker:font-mono marker:text-2xs">
          {REFS.map((r) => <li key={r}>{r}</li>)}
        </ol>
      </Section>
    </>
  );
}
