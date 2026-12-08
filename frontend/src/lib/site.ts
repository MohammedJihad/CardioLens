/** Site-wide constants: the canonical navigation (used by Nav + Footer). */

export type NavLink = { href: string; label: string; blurb?: string };

export const LABS: NavLink[] = [
  { href: "/lab/models", label: "Model comparison", blurb: "Six model families, one pre-registered rule" },
  { href: "/lab/calibration", label: "Calibration", blurb: "When a 10% means 10% — and when it doesn't" },
  { href: "/lab/transportability", label: "Transportability", blurb: "Ranking travels; probabilities drift" },
  { href: "/lab/fairness", label: "Fairness & robustness", blurb: "Subgroups, sample sizes, uncertainty" },
];

export const NAV_LINKS: NavLink[] = [
  { href: "/explorer", label: "Model explorer" },
  { href: "/data", label: "Data" },
  { href: "/library", label: "Library" },
  { href: "/legacy", label: "Legacy 1.x" },
  { href: "/about", label: "About" },
];

export const SITE = {
  name: "CardioLens",
  version: "2.0",
  tagline: "A research lens on cardiovascular risk models.",
  description:
    "CardioLens 2.0 — an open, pre-registered machine-learning research platform on public NHANES and UCI data: transparent logistic regression computed in your browser, model comparison, calibration, transportability across eras, and fairness. Educational; not medical advice.",
  repoUrl: "https://github.com/MohammedJihad/CardioLens",
} as const;

export const THEME_STORAGE_KEY = "cardiolens-theme";
