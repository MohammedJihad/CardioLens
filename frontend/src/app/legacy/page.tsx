import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/v2/charts";
import { Caveat, Finding, PageHeader, Section } from "@/components/v2/ui";
import { reports } from "@/data/reports";
import legacy from "@/data/v2/legacy.json";
import { blob, ci, f3, int } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Legacy CardioLens 1.x",
  description: "The first CardioLens model, the category-encoding bug an audit found in its external validation, the correction, and why it led to CardioLens 2.0.",
};

const PAGES = [
  { href: "/legacy/try", t: "Try the 1.x model", d: "Live demo through the original API (may take a moment to wake)." },
  { href: "/legacy/results", t: "Internal results", d: "Holdout metrics on 61 Cleveland patients." },
  { href: "/legacy/external", t: "External test", d: "Hungarian, VA Long Beach and Switzerland after the correction." },
  { href: "/legacy/thresholds", t: "Thresholds", d: "Recorded sensitivity/specificity trade-offs." },
  { href: "/legacy/transparency", t: "Transparency", d: "Model and data cards of the 1.x model." },
  { href: "/legacy/evidence", t: "Evidence", d: "Provenance reconciliation and what changed." },
];

export default function LegacyPage() {
  const m = reports.metrics;
  const map = legacy.provenance.mappings as Record<string, Record<string, number>>;
  return (
    <>
      <PageHeader kicker="Legacy · CardioLens 1.x" title="The model that taught us what to check."
        lede={<>CardioLens began as a random forest with isotonic calibration, trained on the {int(303)}-patient Cleveland heart-disease data. It reached a holdout ROC-AUC of {f3(m.roc_auc)} on {m.n_test} patients. Then an independent audit started asking where every number came from.</>}
        sources={[
          { label: "CORRECTION_2026-12.md", href: blob("docs/evolution/CORRECTION_2026-12.md") },
          { label: "provenance.json", href: legacy.sources.provenance },
          { label: "superseded results", href: legacy.sources.before },
        ]} />

      <Section kicker="Two tasks" title="1.x and 2.0 answer different questions.">
        <DataTable caption="Legacy versus 2.0 task" head={["", "CardioLens 1.x (legacy)", "CardioLens 2.0"]}
          rows={[
            ["People", "Patients referred for coronary angiography, 1981–1984", "General-population adults 40–79, 1999–2008"],
            ["Outcome", "Angiographic narrowing > 50% at the time of testing", "Cardiovascular death within 10 years"],
            ["Inputs", "13, incl. exercise test, fluoroscopy (ca) and thallium scan (thal)", "7 office measures (labs optional, add nothing)"],
            ["Model", "Random forest + isotonic calibration", "Logistic regression, computed in the browser"],
            ["Validation", "61-patient holdout + three UCI sites", "Pre-registered temporal + two external eras"],
          ]} />
      </Section>

      <Section id="correction" kicker="The correction" title="A category-encoding bug in the external validation."
        intro={<>
          <p>The training CSV is a widely circulated Kaggle copy of the UCI Cleveland file. The code assumed its categories were the UCI codes minus one. They are not: chest-pain type, ST slope and thal were recoded differently, resting ECG was permuted, and the label is inverted. External cohorts were therefore translated into the wrong categories.</p>
          <p>The fix was established two independent ways: all {legacy.provenance.uniquely_matched} of {legacy.provenance.rows} training rows were matched one-to-one to the original UCI records, and the per-code outcome rates reproduce the known clinical signatures.</p>
        </>}>
        <div className="grid gap-s6 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <p className="kicker mb-s2">Reconciled mapping · UCI code → training code (rows)</p>
            <DataTable caption="UCI to training category mapping"
              head={["Field", "Mapping (count)"]}
              rows={Object.entries(map).map(([k, v]) => [k, Object.entries(v).map(([a, n]) => `${a} (${n})`).join(" · ")])} />
          </div>
          <div>
            <p className="kicker mb-s2">Same frozen model · only the translation changed</p>
            <DataTable caption="External validation before and after the correction"
              head={["Cohort", "n", "AUC before", "AUC after (95% CI)", "Brier before → after", "Observed rate"]}
              rows={legacy.external.map((r) => [r.cohort, int(r.before.n as number), f3(r.before.roc_auc as number),
                `${f3(r.after.roc_auc as number)} (${ci(r.after.roc_auc_ci as [number, number])})`,
                `${f3(r.before.brier as number)} → ${f3(r.after.brier as number)}`, f3(r.after.disease_rate as number)])} />
            <div className="mt-s4"><Finding label="What the correction showed">Switzerland&apos;s earlier AUC had been inflated by the bug; Hungarian and VA Long Beach had been deflated. The lesson survived in a sharper form: ranking partly transfers across hospitals, probabilities do not — the same lesson CardioLens 2.0 later measured across eras.</Finding></div>
          </div>
        </div>
      </Section>

      <Section kicker="Other findings of the audit" title="Why we did not simply polish 1.x.">
        <div className="grid gap-s5 md:grid-cols-3">
          {[
            ["Circular inputs", "ca (vessels seen on fluoroscopy) and thal (thallium scan) come from the very work-up the outcome belongs to, and are missing at 42–99% outside Cleveland."],
            ["Tiny evaluation", `The internal holdout had ${m.n_test} patients; intervals were wide and the threshold was chosen at the edge of its search grid.`],
            ["Saturated scores", "Isotonic calibration on 241 training patients produced plateaus, including scores of exactly 1.0 — a probability no model should claim."],
          ].map(([t, d]) => (
            <div key={t} className="border-t border-border pt-s3">
              <p className="text-sm font-semibold text-ink">{t}</p>
              <p className="mt-s1 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-s5"><Caveat>All historical results are preserved byte-for-byte; superseded outputs are archived next to the corrected ones. The 1.x model itself was never retrained or altered.</Caveat></div>
      </Section>

      <Section kicker="Legacy pages" title="Explore CardioLens 1.x as it was shipped.">
        <ul className="grid gap-s4 sm:grid-cols-2 lg:grid-cols-3">
          {PAGES.map((p) => (
            <li key={p.href}>
              <Link href={p.href} className="block h-full rounded-md border border-border bg-surface p-s5 no-underline shadow-xs transition-colors hover:border-border-strong">
                <span className="block font-display text-lg text-ink">{p.t}</span>
                <span className="mt-s1 block text-sm text-muted">{p.d}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
