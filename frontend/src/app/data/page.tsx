import type { Metadata } from "next";
import { DistributionCompare, type HistSet } from "@/components/v2/distribution-compare";
import { DataTable, MiniHistogram } from "@/components/v2/charts";
import { Caveat, PageHeader, Panel, Section } from "@/components/v2/ui";
import { blob, cohorts, int, pct } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Data explorer",
  description: "Seven cohorts behind CardioLens — UCI Cleveland, Hungarian, VA Long Beach, Switzerland and NHANES 1988–2010: sizes, distributions, missingness, participant flow and licences.",
};

const NH = [
  { key: "nhanes3", color: "var(--c-amber)" },
  { key: "nhanes_1999_2008", color: "var(--primary)" },
  { key: "nhanes_2009_2010", color: "var(--accent)" },
];
const UCI = ["uci_cleveland", "hungarian", "va_long_beach", "switzerland"];
const NH_VARS: [string, string][] = [["sbp", "Systolic BP"], ["bmi", "BMI"], ["bp_med", "BP medication"], ["smoker", "Smoking"], ["diabetes", "Diabetes"], ["total_chol", "Total cholesterol"], ["hdl", "HDL"], ["hba1c", "HbA1c"]];
const UCI_VARS = ["trestbps", "chol", "fbs", "restecg", "thalach", "exang", "oldpeak", "slope", "ca", "thal"];

function heat(v: number) {
  const a = Math.min(1, v / 100);
  return { background: `color-mix(in srgb, var(--c-amber) ${Math.round(a * 85)}%, transparent)` };
}

export default function DataPage() {
  const sets: HistSet[] = NH.map(({ key, color }) => ({
    key, color, label: key === "nhanes3" ? `${cohorts[key].label} (${cohorts[key].years})` : cohorts[key].label,
    hist: cohorts[key].histograms, means: cohorts[key].means, missing: cohorts[key].missing_pct,
  }));
  const all = [...NH.map((x) => x.key), ...UCI];

  return (
    <>
      <PageHeader kicker="Data explorer" title="Seven cohorts, four decades, two very different questions."
        lede={<>CardioLens 1.x learned from 303 Cleveland patients referred for angiography in the early 1980s. CardioLens 2.0 learned from {int(cohorts.nhanes_1999_2008.n)} adults in a national survey and followed them for ten years. Same field, different populations, different outcomes — this page shows exactly how.</>}
        sources={[
          { label: "cohorts.json", href: blob("frontend/src/data/v2/cohorts.json") },
          { label: "DATASETS.md", href: blob("research/cardiolens2/DATASETS.md") },
          { label: "build_cohort.py", href: blob("research/cardiolens2/data/build_cohort.py") },
          { label: "build_cohort_r2.py", href: blob("research/cardiolens2/data/build_cohort_r2.py") },
        ]} />

      <Section kicker="Overview" title="At a glance.">
        <DataTable caption="Cohort overview"
          head={["Cohort", "Years", "Role", "People", "Outcome rate", "Outcome"]}
          rows={all.map((k) => {
            const c = cohorts[k];
            const isNh = k.startsWith("nhanes");
            return [c.label, c.years, c.role, int(c.n), pct(isNh ? c.event_rate : c.disease_rate),
              isNh ? `CVD death ≤ ${c.horizon_months / 12} y (${int(c.events)})` : "angiographic narrowing > 50%"];
          })} />
        <div className="mt-s3"><Caveat>The two outcome types are not comparable: UCI records a catheterisation finding in people already referred for testing; NHANES records later cardiovascular death in a general-population sample.</Caveat></div>
      </Section>

      <Section kicker="Distributions" title="Compare the three NHANES eras, variable by variable.">
        <DistributionCompare sets={sets} />
      </Section>

      <Section kicker="Missingness" title="What was not measured.">
        <div className="grid gap-s5 lg:grid-cols-2">
          <Panel title="NHANES cohorts · % missing (imputed by the model pipeline)">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Missing values in NHANES cohorts</caption>
                <thead><tr><th scope="col" className="py-s1 text-left font-mono text-2xs font-medium text-muted">Variable</th>
                  {NH.map((n) => <th key={n.key} scope="col" className="px-s2 py-s1 text-right font-mono text-2xs font-medium text-muted">{cohorts[n.key].years}</th>)}</tr></thead>
                <tbody>
                  {NH_VARS.map(([k, l]) => (
                    <tr key={k} className="border-t border-border">
                      <th scope="row" className="py-s1 text-left font-normal text-ink">{l}</th>
                      {NH.map((n) => <td key={n.key} className="num px-s2 py-s1 text-right font-mono text-xs text-ink" style={heat(cohorts[n.key].missing_pct[k] * 4)}>{cohorts[n.key].missing_pct[k].toFixed(1)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="UCI cohorts · % missing" note="ca (vessels on fluoroscopy) and thal (thallium stress test) were almost never recorded outside Cleveland — one reason Study B found they add nothing transportable.">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Missing values in UCI cohorts</caption>
                <thead><tr><th scope="col" className="py-s1 text-left font-mono text-2xs font-medium text-muted">Feature</th>
                  {UCI.map((k) => <th key={k} scope="col" className="px-s2 py-s1 text-right font-mono text-2xs font-medium text-muted">{cohorts[k].label.replace("UCI ", "").replace(" (Kaggle copy)", "")}</th>)}</tr></thead>
                <tbody>
                  {UCI_VARS.map((f) => (
                    <tr key={f} className="border-t border-border">
                      <th scope="row" className="py-s1 text-left font-mono text-xs font-normal text-ink">{f}</th>
                      {UCI.map((k) => <td key={k} className="num px-s2 py-s1 text-right font-mono text-xs text-ink" style={heat(cohorts[k].missing_pct[f] ?? 0)}>{(cohorts[k].missing_pct[f] ?? 0).toFixed(0)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </Section>

      <Section kicker="Participant flow" title="From survey participants to analysis cohorts.">
        <div className="grid gap-s5 lg:grid-cols-3">
          {NH.map(({ key, color }) => {
            const c = cohorts[key];
            const max = c.flow[0].n;
            return (
              <Panel key={key} title={`${c.label} · ${c.years}`}>
                <ol className="space-y-s2">
                  {c.flow.map((f: { step: string; n: number }, i: number) => (
                    <li key={i}>
                      <div className="flex justify-between gap-s3 text-xs"><span className="text-muted">{f.step}</span><span className="num font-mono text-ink">{int(f.n)}</span></div>
                      <div className="mt-[3px] h-[6px] rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${(f.n / max) * 100}%`, background: color }} /></div>
                    </li>
                  ))}
                </ol>
              </Panel>
            );
          })}
        </div>
      </Section>

      <Section kicker="UCI sites" title="Four hospitals, four very different referral populations.">
        <div className="grid gap-s5 sm:grid-cols-2 lg:grid-cols-4">
          {UCI.map((k) => {
            const c = cohorts[k];
            return (
              <Panel key={k} title={c.label}>
                <p className="num font-display text-3xl text-ink">{pct(c.disease_rate, 0)}</p>
                <p className="text-xs text-muted">with angiographic disease · n={c.n} · {c.male_pct}% male · mean age {c.mean_age}</p>
                <div className="mt-s3"><MiniHistogram edges={c.age_hist.edges} series={[{ label: "age", color: "var(--primary)", counts: c.age_hist.counts }]} title={`Age distribution, ${c.label}`} height={90} /></div>
              </Panel>
            );
          })}
        </div>
      </Section>

      <Section kicker="Sources and licences" title="Where every row comes from.">
        <DataTable caption="Data sources and licences"
          head={["Source", "Licence", "Notes"]}
          rows={[
            ["NHANES 1988–1994 (III), 1999–2010 · CDC/NCHS", "US federal public domain", "Exam, questionnaire and laboratory files; cite per NCHS guidance."],
            ["Public-use Linked Mortality Files, 2019 · NCHS", "US federal public domain", "Follow-up to 31 Dec 2019; some fields perturbed by NCHS to protect confidentiality."],
            ["UCI Heart Disease (Janosi, Steinbrunn, Pfisterer, Detrano) · DOI 10.24432/C52P4X", "CC BY 4.0", "Cleveland, Hungarian, VA Long Beach, Switzerland; `?` = missing."],
            ["Kaggle “heart.csv” (Cleveland copy)", "Derived from UCI", "Label inverted and categories recoded relative to UCI — reconciled record-by-record in 2026 (see Legacy)."],
          ]} />
        <div className="mt-s3"><Caveat>Rejected sources and the reasons (re-packaged duplicates, undocumented labels) are listed in <a href={blob("research/cardiolens2/DATASETS.md")}>DATASETS.md</a>. Raw NHANES files are not redistributed; download scripts record SHA-256 checksums.</Caveat></div>
      </Section>
    </>
  );
}
