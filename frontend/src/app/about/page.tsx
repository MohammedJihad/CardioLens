import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { PageHeader, Section } from "@/components/v2/ui";
import { SITE } from "@/lib/site";
import { blob } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "About & limitations",
  description: "What CardioLens 2.0 can and cannot do, privacy, architecture and how the project is built and verified.",
};

const CAN = [
  "Show how a transparent model ranks research-style input patterns, computed on your device.",
  "Explain, within the model, which inputs pushed a score up or down.",
  "Show — with real data — why ranking can transfer across eras while probabilities drift.",
  "Make a pre-registered ML evaluation readable, including its disappointing parts.",
];
const CANNOT = [
  "Make any claim about a real person's health or give a verdict about a body.",
  "Give medical advice or a recommendation about treatment or testing.",
  "Promise its probabilities hold outside the research data and era it learned from.",
  "Replace a conversation with a qualified clinician.",
];

const STACK = [
  ["Research", "Python 3.12 · scikit-learn · XGBoost · LightGBM · CatBoost · pandas; pre-registered protocols with SHA-256 freezes; bootstrap CIs."],
  ["Model in the browser", "Logistic regression re-implemented in ~150 lines of TypeScript from exported coefficients; parity-tested against scikit-learn on 403 cases."],
  ["Website", "Next.js 15 (App Router, static generation) · TypeScript · Tailwind CSS · hand-built accessible SVG charts · light and dark themes."],
  ["Legacy service", "FastAPI for the 1.x demo only: stateless, rate-limited, body-size capped, security headers, inputs never stored."],
  ["Quality gates", "pytest (pipeline, API, frozen-file hashes) · Node tests (parity, data integrity, banned wording) · type-check · production build."],
];

export default function AboutPage() {
  return (
    <>
      <PageHeader kicker="About" title="What CardioLens can — and can't — do."
        lede="A short, plain account of where this educational research platform is useful and where it is not, how your inputs are handled, and how it is built." />

      <Section kicker="Honest limits" title="Can, and cannot.">
        <div className="grid gap-s5 md:grid-cols-2">
          {[{ t: "Can", items: CAN, mark: "✓", cls: "text-accent-text", bar: "var(--accent)" },
            { t: "Cannot", items: CANNOT, mark: "—", cls: "text-muted", bar: "var(--text-muted)" }].map((c) => (
            <div key={c.t} className="figure border-l-2 p-s6" style={{ borderLeftColor: c.bar }}>
              <h3 className="kicker mb-s4">{c.t}</h3>
              <ul className="space-y-s3">
                {c.items.map((i) => (
                  <li key={i} className="flex gap-s3 text-base leading-normal text-ink">
                    <span aria-hidden="true" className={c.cls}>{c.mark}</span><span>{i}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="figure mt-s6 border-l-2 p-s6" style={{ borderLeftColor: "var(--accent)" }}>
          <h3 className="font-display text-2xl">If you&apos;re worried about your heart.</h3>
          <p className="mt-s3 max-w-measure text-muted">This is an educational research platform, not a source of medical advice. If you have symptoms or concerns, contact a qualified clinician or your local emergency number. CardioLens cannot help with an urgent situation.</p>
        </div>
      </Section>

      <Section kicker="Privacy" title="Your inputs stay with you."
        intro={<>
          <p>The 2.0 model explorer runs entirely in your browser: the coefficients ship with the page and the score is computed on your device. Nothing you enter is sent, stored or logged. There are no accounts, no database, no analytics and no tracking cookies.</p>
          <p>The legacy 1.x demo sends an input pattern to its API to compute a score and a model-based explanation, then forgets it; the API stores nothing and returns errors without echoing inputs.</p>
        </>} />

      <Section kicker="How it is built" title="Architecture.">
        <dl className="grid gap-s4 md:grid-cols-2">
          {STACK.map(([k, v]) => (
            <div key={k} className="border-t border-border pt-s3">
              <dt className="text-sm font-semibold text-ink">{k}</dt>
              <dd className="mt-s1 text-sm leading-relaxed text-muted">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-s6 flex flex-wrap gap-s3">
          <Button href={SITE.repoUrl}>Source code on GitHub</Button>
          <Button href={blob("REPRODUCE.md")} variant="secondary">Reproduce the results</Button>
        </div>
      </Section>
    </>
  );
}
