# CardioLens 2.0 — candidate datasets (verified 2026-12-05)

Legend: ✅ verified from the official source in this session · ⚠️ not verified /
unclear · ❌ disqualifying problem.

| Dataset | Size (independent people) | Outcome & design | Access / license | Fit for CardioLens | Decision |
|---|---|---|---|---|---|
| **NHANES 1999–2008 + 2019 public-use linked mortality** (CDC/NCHS) | 11,937 eligible adults 40–79 after protocol exclusions (from 51,623 participants) ✅ | Prospective: 10-year cardiovascular death, measured BP/lipids/HbA1c, temporal split possible | Federal public-domain data; NCHS asks for citation ✅. Public-use mortality fields are perturbed for confidentiality ✅ | Best available open source for a **pre-test, primary-prevention** risk model with real follow-up | **Primary (Study A)** |
| UCI Heart Disease, four sites (Cleveland, Hungarian, VA, Switzerland) | 920 ✅ (Cleveland 303 incl. 1 duplicate) | Cross-sectional angiographic CAD (1980s) | CC BY 4.0, DOI 10.24432/C52P4X ✅ | Same data as CardioLens 1.x — useful only for the feature-availability and transportability study | **Secondary (Study B)** |
| "Heart Failure Prediction" (Kaggle, fedesoriano), 918 rows | ≤ 918, **not new people** | Merge of the same UCI sites + Statlog with 272 duplicates removed; missing values set to 0 ⚠️ | Kaggle, terms per page ⚠️ | ❌ Re-packaged UCI data; using it as "external" data would be double counting | Rejected |
| UCI Statlog Heart (270) | 270 | Subset/overlap with Cleveland ⚠️ | UCI | ❌ Not independent of the training data | Rejected |
| Kaggle "Cardiovascular Disease dataset" (~70,000) | ~70,000 | "Presence of CVD" at exam; origin, country, years and outcome definition undocumented ⚠️; known implausible BP values | Kaggle; provenance not established ⚠️ | ❌ Large but scientifically unusable without provenance: cannot state who the people are or what the label means | Rejected (could be a data-quality teaching example only) |
| CDC BRFSS (raw yearly files) / UCI "CDC Diabetes Health Indicators" (253,680, BRFSS 2014) | 250k–400k per year | **Self-reported** "ever told" CHD/MI, cross-sectional telephone survey | BRFSS: federal public domain. UCI 891 license field not confirmed ⚠️ | Huge, but the label is self-report *prevalence* (not incidence, not diagnosis); risk factors self-reported; no labs | Candidate for a separate "scale vs label quality" lesson — **not** for the main model |
| PTB-XL (PhysioNet) | 18,869 patients / 21,799 ECGs | 12-lead ECG waveforms with diagnostic statements | CC BY 4.0 ✅ (open) | Different modality and question (ECG interpretation); would be a new product, not CardioLens | Future direction only |
| Framingham Heart Study teaching dataset (BioLINCC) | ~4,400 | 24-year follow-up, CVD events | Requires BioLINCC request/agreement; the teaching file is explicitly anonymised and not for publication of research findings ⚠️ | Good outcomes, but terms do not fit a public portfolio | Not used |
| UK Biobank | ~500,000 | Prospective, rich | Approved researchers + fee | Gold standard, not open | Not accessible now |
| MIMIC-IV / eICU | 100k+ admissions | In-hospital ICU data | Credentialed PhysioNet access + training | Different question (inpatients) | Not suitable |
| Z-Alizadeh Sani (UCI) | 303 | CAD by angiography, Iran | CC BY 4.0 | Small; could serve as an extra non-US external test for Study B-type work | Possible future external check |

## Why NHANES + linked mortality is the right primary source

1. **Independent people at scale**: ~12k after exclusions — 40× Cleveland —
   with no overlap with the UCI data.
2. **A real prediction target with a time horizon**: death from heart disease or
   stroke within 10 years, ascertained from the National Death Index, rather than
   a label measured at the same moment as the predictors.
3. **Predictors that exist before advanced testing**: age, sex, BP, BP medicine,
   smoking, diabetes, BMI, and (tier 1) routine blood tests. Nothing requires
   catheterisation or imaging — the opposite of CardioLens 1.x's `ca`/`thal`.
4. **Temporal validation is built in**: 1999–2004 to develop, 2005–2008 to test.
5. **Open and citable**: public-domain federal data, versioned files, SHA-256
   manifest in `data/download_manifest.json`.

## Honest limits of the primary source

- The **number of events**, not the number of people, limits model complexity:
  222 CVD deaths in development and 149 in validation.
- Outcome is CVD **death**, not non-fatal heart attack or stroke (not available in
  public-use files).
- US population; prior-CVD exclusion relies on self-report; public-use mortality
  data are perturbed; survey weights are not used in model fitting.

## R2 external validation sources (added 2026-12-06, see PROTOCOL_R2.md)
| Source | Size after exclusions | Role | Licence |
|---|---|---|---|
| NHANES III (1988–1994) adult/exam/lab + 2019 public-use LMF | 7,500 adults 40–79, 392 CVD deaths in 10 years | Primary external validation (different era and survey design) | Federal public domain; NCHS citation ✅ |
| NHANES 2009–2010 + 2019 public-use LMF | 3,125 adults 40–79, 61 CVD deaths in 9 years | Supporting external validation (later cycle) | Federal public domain ✅ |
