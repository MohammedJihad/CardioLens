import type { Metadata } from "next";
import { Explorer } from "@/components/v2/explorer";
import { PageHeader, Section, Caveat } from "@/components/v2/ui";
import { DataTable } from "@/components/v2/charts";
import { LR } from "@/lib/v2/model";
import { FEATURE_LABEL, FEATURE_UNIT, blob, f2, f3, int, studies } from "@/lib/v2/data";

export const metadata: Metadata = {
  title: "Model explorer",
  description: "Score a research-style input pattern with the CardioLens 2.0 logistic regression — computed in your browser, with a model-based explanation and percentile.",
};

export default function ExplorerPage() {
  const n3 = studies.r2.cohorts.nhanes3;
  const n9 = studies.r2.cohorts.nhanes_2009_2010;
  const drift = n3.recalibration_in_the_large.logreg__tier0_office__all.era_drift_odds_ratio as number;
  const laterOE = n9.models.logreg__tier0_office__all.o_e as number;
  const t0 = LR.tiers.tier0_office;
  const t1 = LR.tiers.tier1_labs;

  const coefRows = (t: typeof t0) =>
    t.feature_names_out.map((name, i) => {
      const isCont = name.startsWith("cont__") && !name.includes("missingindicator");
      const isInd = name.includes("missingindicator");
      const base = name.replace(/^(cont|bin)__/, "").replace("missingindicator_", "");
      const label = isInd ? `${FEATURE_LABEL[base]} — unknown flag` : FEATURE_LABEL[base];
      const ci = name.startsWith("cont__") ? i : -1;
      const per = isCont ? `per SD (${f2(t.scaler_scale[ci])} ${FEATURE_UNIT[base] ?? ""})` : isInd ? "per SD of flag" : "yes vs no";
      return [label, f3(t.coef[i]), f2(Math.exp(t.coef[i])), per];
    });

  return (
    <>
      <PageHeader kicker="Model explorer · runs in your browser" title="Score a research-style input pattern."
        lede={<>The CardioLens 2.0 primary model is a logistic regression on seven office measures, refit on {int(LR.fitted_on.all_1999_2008.n)} NHANES 1999–2008 participants and frozen before external validation. The same arithmetic runs here, in your browser, and is tested against Python to 12 decimal places.</>}
        sources={[
          { label: "model-lr coefficients", href: blob("research/cardiolens2/results/r2_frozen_models/logreg__tier0_office__coefficients.json") },
          { label: "frozen-model manifest", href: blob("research/cardiolens2/results/r2_frozen_models/MANIFEST.json") },
          { label: "parity test", href: blob("frontend/tests/v2-engine.test.mjs") },
        ]} />
      <div className="mx-auto max-w-wide px-s5 py-s7">
        <Explorer eraOddsRatio={drift} laterEraOE={laterOE} />
      </div>

      <Section id="how" kicker="How the score is computed" title="Seven numbers in, one transparent equation out."
        intro={<>
          <p>Missing inputs are filled with the training median (or most common answer) and flagged; continuous inputs are standardised with the training mean and SD; then <span className="font-mono text-sm">score = σ(intercept + Σ coefficient × input)</span>. Odds ratios below are per standard deviation for continuous inputs and yes-vs-no for the rest.</p>
          <p>Intercept: <span className="num font-mono">{f3(t0.intercept)}</span> (office) · <span className="num font-mono">{f3(t1.intercept)}</span> (+ labs). Regularisation C = {t0.C} and {t1.C}, chosen on development data in Study A. Model file SHA-256 <span className="break-all font-mono text-2xs">{t0.model_sha256.slice(0, 16)}…</span></p>
        </>}>
        <div className="grid gap-s6 lg:grid-cols-2">
          <div>
            <p className="kicker mb-s3">Primary · office measures</p>
            <DataTable caption="Office-tier coefficients" head={["Input", "Coefficient", "Odds ratio", "Scale"]} rows={coefRows(t0)} />
          </div>
          <div>
            <p className="kicker mb-s3">Secondary · office + standard labs</p>
            <DataTable caption="Lab-tier coefficients" head={["Input", "Coefficient", "Odds ratio", "Scale"]} rows={coefRows(t1)} />
          </div>
        </div>
      </Section>

      <Section kicker="Scope and limits" title="Where this score means something — and where it doesn't.">
        <div className="grid gap-s5 md:grid-cols-3">
          {[
            ["Population", "US adults aged 40–79 in NHANES 1999–2008 with no self-reported heart attack, coronary disease, angina, heart failure or stroke. Ages outside 40–79 are not accepted."],
            ["Outcome", "Death from heart disease or cerebrovascular disease within 10 years (public-use linked mortality, follow-up to 2019). Non-fatal events are not observed."],
            ["Level vs ranking", `Absolute risk is anchored to 1999–2008: in NHANES III the observed level was ×${f2(drift)} on the odds scale, in 2009–10 lower (O/E ${f2(laterOE)}). Ranking held in both (AUC ${f3(n3.models.logreg__tier0_office__all.roc_auc)} and ${f3(n9.models.logreg__tier0_office__all.roc_auc)}).`],
            ["Within older ages", "Most of the model's ranking ability comes from age. Within ages 60–79 the AUC is about 0.69 in both Study A and NHANES III."],
            ["Not causal", "Contributions describe how this model weighs inputs. Changing an input in the explorer does not describe what would happen to a person."],
            ["Not clinical", "An educational ML demo on historical public research data. Not medical advice and not validated outside the US."],
          ].map(([t, d]) => (
            <div key={t} className="border-t border-border pt-s3">
              <p className="text-sm font-semibold text-ink">{t}</p>
              <p className="mt-s2 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-s6"><Caveat>Percentiles compare this pattern with the model scores of the {int(t0.reference_population.n)} 1999–2008 participants used to fit the model (per age band: 40–49, 50–59, 60–69, 70–79).</Caveat></div>
      </Section>
    </>
  );
}
