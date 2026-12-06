/** Client-safe access to the exported LR coefficients only (small JSON). */
import modelJson from "@/data/v2/model-lr.json";
import type { TierCoefficients } from "./engine";

export type TierKey = "tier0_office" | "tier1_labs";
export type TierModel = TierCoefficients & {
  model_file: string; model_sha256: string; C: number;
  reference_population: {
    n: number; percentiles: number[]; mean_score: number; observed_rate: number;
    by_age_band: Record<string, { n: number; percentiles: number[] }>;
  };
};
export const LR = modelJson as unknown as {
  source: string; task: string;
  fitted_on: Record<string, { n: number; events: number }>;
  tiers: Record<TierKey, TierModel>;
};
