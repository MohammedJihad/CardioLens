/** Illustrative research-style input patterns for the model explorer (not real people). */
import type { Profile } from "./engine";

export const PRESETS: { id: string; label: string; note: string; p: Profile }[] = [
  { id: "a", label: "Pattern A", note: "45 · female · no risk factors", p: { age: 45, male: 0, sbp: 116, bmi: 24.5, bp_med: 0, smoker: 0, diabetes: 0, total_chol: 190, hdl: 62, hba1c: 5.3 } },
  { id: "b", label: "Pattern B", note: "58 · male · smoker", p: { age: 58, male: 1, sbp: 138, bmi: 29, bp_med: 0, smoker: 1, diabetes: 0, total_chol: 225, hdl: 42, hba1c: 5.7 } },
  { id: "c", label: "Pattern C", note: "68 · female · treated BP, diabetes", p: { age: 68, male: 0, sbp: 146, bmi: 31.5, bp_med: 1, smoker: 0, diabetes: 1, total_chol: 205, hdl: 48, hba1c: 7.4 } },
  { id: "d", label: "Pattern D", note: "76 · male · several factors", p: { age: 76, male: 1, sbp: 162, bmi: 27, bp_med: 1, smoker: 1, diabetes: 1, total_chol: 240, hdl: 38, hba1c: 7.9 } },
];
