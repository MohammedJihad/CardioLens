"""Apply the December-2026 external-validation correction to the dossier PDF.

The original WeasyPrint builder is not in the repository, so instead of
re-rendering 36 pages (and losing the design) this script patches the PDF
surgically:

1. Archives the original PDF and charts under ``docs/final-dossier/superseded/``
   (only if not archived already — the archive is never overwritten).
2. Regenerates the three affected charts from ``reports/`` (read-only):
   external ROC-AUC (Fig 3), missingness (Fig 4) and Brier (Fig 6).
3. Swaps those images inside the PDF in place.
4. Replaces each outdated number at its exact position, re-typeset with the
   PDF's own embedded fonts (IBM Plex / Hanken) at the original size and colour.
5. Adds a one-line correction notice under the Section 7 table.
6. Verifies that no outdated value remains in the PDF text.

Run from the repo root:  python docs/final-dossier/build/update_dossier_2026_12.py
Requires: pymupdf, matplotlib (see the reproduction guide).
"""
from __future__ import annotations

import csv
import json
import shutil
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pymupdf as fitz  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
DOSSIER = ROOT / "docs/final-dossier"
PDF = DOSSIER / "CardioLens_Project_Dossier.pdf"
ASSETS = DOSSIER / "assets"
ARCHIVE = DOSSIER / "superseded/2026-06_original"
REPORTS = ROOT / "reports"

NAVY, TEAL, CORAL = "#1F2A44", "#2E8F83", "#C2634F"
AMBER, AMBER_LIGHT, INK, MUTED, GRID = "#C98A3C", "#DDAA70", "#16181D", "#5B6068", "#E2E2DC"

OLD_TO_NEW_KEYS = {  # outdated value -> (cohort, metric) it must be replaced by
    "0.857": ("Hungarian", "roc_auc"), "0.178": ("Hungarian", "brier"),
    "0.672": ("VA Long Beach", "roc_auc"), "0.339": ("VA Long Beach", "brier"),
    "0.810": ("Switzerland", "roc_auc"), "0.337": ("Switzerland", "brier"),
}


def load_rows() -> dict:
    with open(REPORTS / "external_validation_metrics.csv", encoding="utf-8") as fh:
        return {r["cohort"]: r for r in csv.DictReader(fh)}


def internal() -> dict:
    return json.loads((REPORTS / "metrics.json").read_text(encoding="utf-8"))["test_metrics"]


def page_background(doc) -> tuple:
    pix = doc[11].get_pixmap(dpi=36)
    r, g, b = pix.pixel(5, 5)[:3]
    return (r / 255, g / 255, b / 255)


def _style(ax, bg):
    ax.set_facecolor(bg)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(GRID)
    ax.tick_params(colors=MUTED, labelsize=13, length=0)
    ax.yaxis.grid(True, color=GRID, lw=1)
    ax.set_axisbelow(True)


def chart_auc(rows, bg, size_px, out):
    names = ["Internal", "Hungarian", "VA Long Beach", "Switzerland"]
    vals = [internal()["roc_auc"]] + [float(rows[n]["roc_auc"]) for n in names[1:]]
    cis = [None] + [[float(x) for x in rows[n]["roc_auc_ci"].strip("[]").split(",")] for n in names[1:]]
    fig, ax = plt.subplots(figsize=(size_px[0] / 150, size_px[1] / 150), dpi=150, facecolor=bg)
    _style(ax, bg)
    bars = ax.bar(names, vals, width=0.55, color=[TEAL] + [NAVY] * 3)
    for i, (b, v, ci) in enumerate(zip(bars, vals, cis)):
        if ci:
            ax.errorbar(b.get_x() + b.get_width() / 2, v, yerr=[[v - ci[0]], [ci[1] - v]],
                        color=INK, capsize=6, lw=1.4)
        top = ci[1] if ci else v
        ax.text(b.get_x() + b.get_width() / 2, top + 0.025, f"{v:.3f}", ha="center",
                fontsize=14, fontweight="bold", color=INK)
    ax.axhline(0.5, color=MUTED, ls="--", lw=1)
    ax.text(3.45, 0.515, "Chance (0.5)", color=MUTED, fontsize=11, ha="right")
    ax.set_ylim(0, 1.08)
    ax.set_ylabel("ROC-AUC", color=INK, fontsize=13)
    fig.tight_layout()
    fig.savefig(out, facecolor=bg)
    plt.close(fig)


def chart_missing(rows, bg, size_px, out):
    names = ["Hungarian", "VA Long Beach", "Switzerland"]
    ca = [float(rows[n]["ca_missing_%"]) for n in names]
    th = [float(rows[n]["thal_missing_%"]) for n in names]
    fig, ax = plt.subplots(figsize=(size_px[0] / 150, size_px[1] / 150), dpi=150, facecolor=bg)
    _style(ax, bg)
    x = range(len(names))
    w = 0.36
    b1 = ax.bar([i - w / 2 for i in x], ca, w, color=AMBER, label="ca — major vessels (#1 feature)")
    b2 = ax.bar([i + w / 2 for i in x], th, w, color=AMBER_LIGHT, label="thal — thallium stress-test result")
    for bars in (b1, b2):
        for b in bars:
            ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 2, f"{b.get_height():.0f}%",
                    ha="center", fontsize=13, fontweight="bold", color=INK)
    ax.set_xticks(list(x), names)
    ax.set_ylim(0, 112)
    ax.set_ylabel("% missing in cohort", color=INK, fontsize=13)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=2, frameon=False, fontsize=12)
    fig.tight_layout()
    fig.savefig(out, facecolor=bg)
    plt.close(fig)


def chart_brier(rows, bg, size_px, out):
    names = ["Internal", "Hungarian", "VA", "Switzerland"]
    vals = [internal()["brier_score"]] + [float(rows[n]["brier"]) for n in
                                          ("Hungarian", "VA Long Beach", "Switzerland")]
    fig, ax = plt.subplots(figsize=(size_px[0] / 150, size_px[1] / 150), dpi=150, facecolor=bg)
    _style(ax, bg)
    bars = ax.bar(names, vals, width=0.6, color=[TEAL] + [CORAL] * 3)
    for b, v in zip(bars, vals):
        ax.text(b.get_x() + b.get_width() / 2, v + 0.008, f"{v:.3f}", ha="center",
                fontsize=14, fontweight="bold", color=INK)
    ax.set_ylim(0, 0.4)
    ax.set_ylabel("Brier score (lower = better)", color=INK, fontsize=13)
    fig.tight_layout()
    fig.savefig(out, facecolor=bg)
    plt.close(fig)


def blank(bg, size_px, out):
    fig = plt.figure(figsize=(size_px[0] / 150, size_px[1] / 150), dpi=150, facecolor=bg)
    fig.savefig(out, facecolor=bg)
    plt.close(fig)


def embedded_font(doc, page, basename_suffix):
    for xref, _ext, _type, name, *_ in page.get_fonts():
        if name.split("+")[-1] == basename_suffix:
            _n, _e, _t, buf = doc.extract_font(xref)
            return fitz.Font(fontbuffer=buf)
    raise LookupError(basename_suffix)


def replace_number(doc, pno, old, new, font_name):
    page = doc[pno]
    hits = page.search_for(old)
    if not hits:
        return 0
    font = embedded_font(doc, page, font_name)
    spans = [s for b in page.get_text("dict")["blocks"] for line in b.get("lines", [])
             for s in line["spans"] if old in s["text"]]
    writes = []
    for rect in hits:
        span = min(spans, key=lambda s: abs(s["bbox"][1] - rect.y0))
        c = span["color"]
        color = ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)
        assert all(font.has_glyph(ord(ch)) for ch in new), (old, new)
        page.add_redact_annot(rect, fill=False)
        writes.append((fitz.Point(rect.x0, span["origin"][1]), span["size"], color))
    page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,
                          graphics=fitz.PDF_REDACT_LINE_ART_NONE)
    for origin, size, color in writes:
        tw = fitz.TextWriter(page.rect)
        tw.append(origin, new, font=font, fontsize=size)
        tw.write_text(page, color=color)
    return len(hits)


def main() -> None:
    rows = load_rows()
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    if not (ARCHIVE / PDF.name).exists():
        shutil.copy2(PDF, ARCHIVE / PDF.name)
        for name in ("chart_external_auc.png", "chart_missingness.png", "chart_brier.png"):
            shutil.copy2(ASSETS / name, ARCHIVE / name)

    doc = fitz.open(ARCHIVE / PDF.name)          # always patch from the pristine original
    bg = page_background(doc)
    tmp = DOSSIER / "build/_tmp"
    tmp.mkdir(exist_ok=True)

    # Visible chart images (xref -> generator) and the hidden underlays to blank.
    visible = {501: chart_auc, 504: chart_missing, 401: chart_brier}
    for xref, fn in visible.items():
        pix = fitz.Pixmap(doc, xref)
        out = tmp / f"{xref}.png"
        fn(rows, bg, (pix.width, pix.height), out)
        doc[11].replace_image(xref, filename=str(out))
    for xref in (382, 384):                        # underlays fully covered by 501/504
        pix = fitz.Pixmap(doc, xref)
        out = tmp / f"blank_{xref}.png"
        blank(bg, (pix.width, pix.height), out)
        doc[11].replace_image(xref, filename=str(out))
    for xref, name in ((501, "chart_external_auc.png"), (504, "chart_missingness.png"),
                       (401, "chart_brier.png")):
        shutil.copy2(tmp / f"{xref}.png", ASSETS / name)

    new = {old: f"{float(rows[c][m]):.3f}" for old, (c, m) in OLD_TO_NEW_KEYS.items()}
    max_brier = f"{max(float(r['brier']) for r in rows.values()):.3f}"
    count = 0
    # Page 4 says "Brier 0.137 internal -> up to <worst external> external".
    count += replace_number(doc, 3, "0.339", max_brier, "Hanken")
    for old in ("0.857", "0.178", "0.672", "0.339", "0.810", "0.337"):
        count += replace_number(doc, 11, old, new[old], "Plex")
    for old in ("0.857", "0.672", "0.178", "0.339"):
        repl = new[old]
        if old == "0.339":                         # "0.178–0.339" is the external Brier RANGE
            repl = f"{max(float(r['brier']) for r in rows.values()):.3f}"
        if old == "0.178":
            repl = f"{min(float(r['brier']) for r in rows.values()):.3f}"
        count += replace_number(doc, 12, old, repl, "Hanken")

    # Correction notice under the Section 7 table (caption font).
    page = doc[11]
    plex = embedded_font(doc, page, "Plex")
    note = ("Corrected Dec 2026: external category codes were re-mapped and these values regenerated "
            "with the same frozen model.")
    note2 = "Superseded values and details: docs/evolution/CORRECTION_2026-12.md"
    if all(plex.has_glyph(ord(ch)) for ch in note + note2):
        tw = fitz.TextWriter(page.rect)
        tw.append(fitz.Point(48.2, 578), note, font=plex, fontsize=7.6)
        tw.append(fitz.Point(48.2, 588), note2, font=plex, fontsize=7.6)
        tw.write_text(page, color=(0.357, 0.376, 0.408))
    else:
        page.insert_text((48.2, 578), note, fontsize=7.2, fontname="helv", color=(0.36, 0.38, 0.41))
        page.insert_text((48.2, 588), note2, fontsize=7.2, fontname="helv", color=(0.36, 0.38, 0.41))

    doc.set_metadata({**doc.metadata, "title": "CardioLens — Project Dossier (corrected Dec 2026)",
                      "modDate": fitz.get_pdf_now()})
    doc.save(PDF, garbage=3, deflate=True)
    shutil.rmtree(tmp)

    text = "".join(p.get_text() for p in fitz.open(PDF))
    stale = [v for v in ("0.857", "0.672", "0.810", "0.178", "0.339", "0.337") if v in text]
    print(f"replaced {count} numbers; stale values remaining: {stale or 'none'}")
    assert not stale


if __name__ == "__main__":
    main()
