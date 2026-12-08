import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EraDrift, type EraPoint } from "@/components/v2/era-drift";
import { Finding, Section, Stat } from "@/components/v2/ui";
import { LensMark } from "@/components/chrome/lens-mark";
import { LABS } from "@/lib/site";
import { cohorts, eras, f2, f3, int, studies, temporalRow } from "@/lib/v2/data";

export default function HomePage() {
  const e = eras();
  const points: EraPoint[] = e.map((x) => ({
    key: x.key, label: x.label, cohort: x.cohort, role: x.role, horizon: x.horizon,
    auc: x.m.roc_auc, aucCi: x.m.roc_auc_ci!, oe: x.m.o_e, oeCi: x.m.o_e_ci, n: x.m.n!, events: x.m.events!,
  }));
  const a = studies.study_a;
  const n3 = studies.r2.cohorts.nhanes3;
  const gates = n3.gates;
  const drift = n3.recalibration_in_the_large.logreg__tier0_office__all.era_drift_odds_ratio;
  const bal = a.imbalance_arms.find((r: { model: string; tier: string }) => r.model === "logreg_balanced" && r.tier === "tier1_labs").raw;
  const lr1 = temporalRow("logreg", "tier1_labs")!;
  const tierDelta = a.tier_comparison.logreg.delta_auc_tier1_minus_tier0 as [number, number];
  const nTotal = cohorts.nhanes_1999_2008.n + cohorts.nhanes3.n + cohorts.nhanes_2009_2010.n;

  return (
    <>
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="grid-paper pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_70%_30%,#000_10%,transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-wide items-center gap-s8 px-s5 pb-s8 pt-s8 lg:grid-cols-[1.02fr_1fr] lg:pt-s9">
          <div className="rise">
            <p className="eyebrow flex items-center gap-s2"><LensMark className="h-4 w-4" /> CardioLens 2.0 · pre-registered ML research</p>
            <h1 className="mt-s4 text-balance text-4xl leading-tight md:text-5xl">
              Ranking travels. <span className="text-muted">Probabilities</span> <em className="not-italic text-drift">drift.</em>
            </h1>
            <p className="mt-s5 max-w-[56ch] text-lg leading-normal text-muted">
              An open research platform on {int(nTotal)} adults from three decades of public US survey data. One frozen,
              transparent model — computed in your browser — and the honest evidence of what it can and cannot carry
              across time.
            </p>
            <div className="mt-s6 flex flex-wrap gap-s3">
              <Button href="/explorer">Open the model explorer</Button>
              <Button href="/lab/transportability" variant="secondary">See why it drifts</Button>
            </div>
            <dl className="mt-s7 grid max-w-[34rem] grid-cols-3 gap-s4">
              <div><dt className="kicker">Model</dt><dd className="mt-s1 text-sm text-ink">Logistic regression, 7 office inputs</dd></div>
              <div><dt className="kicker">Outcome</dt><dd className="mt-s1 text-sm text-ink">10-year cardiovascular death</dd></div>
              <div><dt className="kicker">Runs</dt><dd className="mt-s1 text-sm text-ink">In your browser, nothing stored</dd></div>
            </dl>
          </div>
          <div className="figure rise p-s5 [animation-delay:120ms]">
            <div className="mb-s3 flex items-baseline justify-between gap-s3">
              <p className="kicker">One frozen model · three eras</p>
              <Link href="/lab/transportability" className="font-mono text-2xs no-underline">explore →</Link>
            </div>
            <EraDrift eras={points} />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- Key numbers */}
      <section className="mx-auto max-w-wide px-s5 py-s7" aria-label="Key results">
        <div className="grid gap-s6 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="External ROC-AUC · NHANES III" value={f3(n3.models.logreg__tier0_office__all.roc_auc)}
            sub={`95% CI ${f3(n3.models.logreg__tier0_office__all.roc_auc_ci[0])}–${f3(n3.models.logreg__tier0_office__all.roc_auc_ci[1])} · gate G1 ≥ 0.70 on the lower bound`} tone="accent" />
          <Stat label="Era drift · odds ratio" value={`×${f2(drift)}`} sub="1988–94 deaths exceeded what a 1999–2008 model expects — predicted in writing before the run" tone="drift" />
          <Stat label="Lab tests added" value={`${tierDelta[0] > 0 ? "+" : ""}${f3(tierDelta[0])} to ${f3(tierDelta[1])}`} sub="ΔAUC 95% CI (temporal validation) — cholesterol, HDL and HbA1c did not improve ranking" />
          <Stat label="Development cohort" value={int(a.n_dev + a.n_val)} sub={`independent adults, NHANES 1999–2008 · ${a.events_dev + a.events_val} cardiovascular deaths`} />
        </div>
      </section>
      <div className="ruler mx-auto max-w-wide" aria-hidden="true" />

      {/* ------------------------------------------------------------- Findings */}
      <Section kicker="What the evidence says" title="Four findings, each traceable to a result file."
        intro={<p>Every claim below is computed from committed experiment outputs, under a protocol whose hash was frozen before any data was downloaded. Where a result was disappointing, it stays on the page.</p>}>
        <div className="grid gap-s5 md:grid-cols-2">
          <Finding label="01 · Model choice">
            The simplest model was enough. Under a pre-registered one-standard-error rule, logistic regression was selected
            over spline LR, random forest, XGBoost, LightGBM and CatBoost — no flexible model was clearly better on
            temporal validation. <Link href="/lab/models">Model comparison →</Link>
          </Finding>
          <Finding label="02 · Transportability">
            Ranking held in every era (AUC {e.map((x) => f3(x.m.roc_auc)).join(", ")}) while the level of risk did not
            (observed/expected {e.map((x) => f2(x.m.o_e)).join(", ")}). Absolute risk is anchored to its era.{" "}
            <Link href="/lab/transportability">Transportability lab →</Link>
          </Finding>
          <Finding label="03 · Calibration">
            &ldquo;Balancing&rdquo; the classes destroyed calibration: the mean predicted risk became {f3(bal.mean_pred)} against an
            observed {f3(bal.prevalence)}, while the unweighted model stayed at O/E {f2(lr1.o_e)}.{" "}
            <Link href="/lab/calibration">Calibration lab →</Link>
          </Finding>
          <Finding label="04 · Fairness">
            In NHANES III every subgroup with at least 20 events stayed within the pre-set band after era recalibration{gates.G3_fairness.requires_visible_warning ? " — except those flagged" : ""}. Women were
            under-estimated relative to men in two separate eras; within ages 60–79 ranking falls to about 0.69.{" "}
            <Link href="/lab/fairness">Fairness lab →</Link>
          </Finding>
        </div>
      </Section>

      {/* ----------------------------------------------------------------- Labs */}
      <Section kicker="Laboratories" title="Interactive instruments, not slides."
        intro={<p>Each lab reads the same research snapshot. Change a setting and the figures recompute — the numbers you see are the numbers in the repository.</p>}>
        <ul className="grid gap-s4 sm:grid-cols-2 lg:grid-cols-3">
          {[{ href: "/explorer", label: "Model explorer", blurb: "Score a research-style profile in your browser and see which inputs move it" },
            ...LABS,
            { href: "/data", label: "Data explorer", blurb: "Seven cohorts, from 1981 Cleveland to 2010 NHANES" },
          ].map((l, i) => (
            <li key={l.href}>
              <Link href={l.href} className="group flex h-full flex-col rounded-md border border-border bg-surface p-s5 no-underline shadow-xs transition-[border-color,box-shadow,transform] duration-base hover:-translate-y-[2px] hover:border-border-strong hover:shadow-md">
                <span className="num font-mono text-2xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-s3 font-display text-xl text-ink">{l.label}</span>
                <span className="mt-s2 text-sm leading-normal text-muted">{l.blurb}</span>
                <span className="mt-auto pt-s4 font-mono text-2xs text-accent-text">open <span className="inline-block transition-transform group-hover:translate-x-1" aria-hidden="true">→</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* ------------------------------------------------------------ Evolution */}
      <Section kicker="How the project evolved" title="From a 303-row classifier to a pre-registered study."
        intro={<p>CardioLens began as a random-forest model on the Cleveland heart-disease data. An audit found a category-encoding bug in its external validation; the correction, and the questions it raised, led to 2.0.</p>}>
        <ol className="relative grid gap-s5 border-l border-border pl-s6 md:grid-cols-4 md:border-l-0 md:border-t md:pl-0 md:pt-s6">
          {[
            { k: "1.x", t: "Cleveland classifier", d: "Random forest + isotonic on 303 patients; external test on three UCI sites.", href: "/legacy" },
            { k: "Dec 2026", t: "Encoding correction", d: "Category codes were mistranslated for the external cohorts; results regenerated, originals archived.", href: "/legacy#correction" },
            { k: "Study A", t: "NHANES, pre-registered", d: `${int(a.n_dev + a.n_val)} adults, six model families, temporal validation used once.`, href: "/lab/models" },
            { k: "R2", t: "External validation", d: `NHANES III and 2009–10: gates G1, G2b, G3 passed; absolute risk is era-anchored.`, href: "/lab/transportability" },
          ].map((s) => (
            <li key={s.k} className="relative">
              <span className="absolute -left-[calc(1.5rem+5px)] top-1 h-[9px] w-[9px] rounded-full border-2 border-accent bg-bg md:-top-[calc(1.5rem+5px)] md:left-0" aria-hidden="true" />
              <p className="font-mono text-2xs uppercase tracking-wide text-accent-text">{s.k}</p>
              <p className="mt-s1 font-display text-lg text-ink">{s.t}</p>
              <p className="mt-s1 text-sm text-muted">{s.d}</p>
              <Link href={s.href} className="mt-s2 inline-block font-mono text-2xs no-underline">read →</Link>
            </li>
          ))}
        </ol>
      </Section>

      {/* ---------------------------------------------------------------- Scope */}
      <section className="mx-auto max-w-wide px-s5">
        <div className="figure grid gap-s6 p-s6 md:grid-cols-[1fr_2fr] md:p-s7">
          <div>
            <p className="kicker">Scope</p>
            <p className="mt-s2 font-display text-2xl text-ink">What this is — and is not.</p>
          </div>
          <div className="grid gap-s5 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-ink">It is</p>
              <ul className="mt-s2 space-y-s2 text-sm text-muted">
                <li>An educational ML demo on historical public research data.</li>
                <li>A model score: an estimated 10-year probability of cardiovascular death in a US research population, anchored to 1999–2008.</li>
                <li>A case study in pre-registration, calibration and transportability.</li>
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">It is not</p>
              <ul className="mt-s2 space-y-s2 text-sm text-muted">
                <li>Medical advice, a clinical tool, or a statement about any real person.</li>
                <li>Validated outside the United States, or on non-fatal events.</li>
                <li>A causal model — inputs are predictive associations, not causes.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
