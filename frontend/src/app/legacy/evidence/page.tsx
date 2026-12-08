import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { Card } from "@/components/ui/card";
import { reports } from "@/data/reports";
// Copy of docs/evolution/provenance.json kept inside the app so Vercel builds
// with Root Directory = frontend still resolve it (drift is checked by quality.test.cjs).
import provenance from "@/data/provenance.json";

export const metadata = { title: "Evidence & provenance" };
export default function EvidencePage() {
  return <div className="mx-auto max-w-container px-s5 py-s9">
    <SectionHeader as="h1" eyebrow="Evidence before confidence" headline="Know what the numbers can support."
      intro="A research result is only as interpretable as its source, encoding and evaluation procedure. This page records what was checked, what was wrong, and what was corrected." />
    <div className="mt-s7 grid gap-s5 md:grid-cols-2">
      <Card className="p-s6"><p className="eyebrow">Frozen model</p><h2 className="mt-s3 text-2xl">Same model, corrected inputs</h2><p className="mt-s3 text-muted">The model was not retrained and internal results are unchanged. Internal results describe a small retrospective holdout. They do not estimate future heart-attack risk or establish medical usefulness.</p></Card>
      <Card className="p-s6"><p className="eyebrow">Corrected December 2026</p><h2 className="mt-s3 text-2xl">External category mismatch</h2><p className="mt-s3 text-muted">The first external validation translated the codes for chest pain, ST slope, thallium and resting ECG incorrectly, and the input form showed the same wrong labels. Both were fixed and the external results regenerated with the same model: Hungarian ROC-AUC is now {reports.external.hungarian.roc_auc.toFixed(3)}, VA {reports.external.va.roc_auc.toFixed(3)}, Switzerland {reports.external.switzerland.roc_auc.toFixed(3)}. The superseded results are archived in the repository, not deleted.</p></Card>
    </div>
    <Card className="mt-s5 p-s6"><h2 className="text-2xl">A traceable source check</h2>
      <p className="mt-s3 text-muted">Matched {provenance.uniquely_matched} supplied rows to unique original-source candidates on eight unchanged fields. Repeated records remain repeated; this is a provenance check, not independent clinical validation. The original outcome supports the project&apos;s binary target inversion.</p>
      <div className="mt-s5 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="py-s3 text-left">Observed original UCI → training-code pairs, with matched row counts</caption><thead><tr><th scope="col" className="p-s2">Field</th><th scope="col" className="p-s2">Observed pairs</th></tr></thead><tbody>{Object.entries(provenance.mappings).map(([name,pairs]) => <tr key={name} className="border-t border-border"><th scope="row" className="p-s2 font-mono">{name}</th><td className="p-s2">{Object.entries(pairs).map(([pair,n]) => `${pair} (${n})`).join("; ")}</td></tr>)}</tbody></table></div>
      <p className="mt-s4 text-sm text-muted">Source: <a href="https://archive.ics.uci.edu/dataset/45/heart+disease">UCI Heart Disease</a>, Janosi and colleagues, DOI 10.24432/C52P4X, CC BY 4.0. Audit method and hashes are retained with the project.</p>
    </Card>
    <div className="mt-s7 grid gap-s5 md:grid-cols-2">
      <Card className="p-s6"><h2 className="text-2xl">Threshold evidence</h2><p className="mt-s3 text-muted">The operating threshold {reports.thresholds.selected.toFixed(2)} was chosen on training out-of-fold predictions, at the lowest point of the searched grid. On the 61-case holdout it records sensitivity {reports.thresholds.sens_selected.toFixed(3)} and specificity {reports.thresholds.spec_selected.toFixed(3)}. The 5:1 error-cost ratio is illustrative, not clinical.</p><Link href="/legacy/thresholds" className="mt-s4 inline-block">Explore recorded tradeoffs →</Link></Card>
      <Card className="p-s6"><h2 className="text-2xl">Read the methods separately</h2><p className="mt-s3 text-muted">Brier measures probabilistic accuracy, not calibration alone. Nested CV evaluates a model-selection procedure. Subgroup analysis uses an uncalibrated pipeline. Local factors are one-at-a-time perturbations, not additive SHAP values or causal effects.</p><a className="mt-s4 inline-block" href="https://scikit-learn.org/stable/modules/calibration">How probability calibration is assessed →</a></Card>
    </div>
  </div>;
}
