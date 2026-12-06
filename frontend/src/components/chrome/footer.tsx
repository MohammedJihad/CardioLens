import * as React from "react";
import Link from "next/link";
import { LABS, SITE } from "@/lib/site";
import { LensMark } from "./lens-mark";

const COLS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  { title: "Explore", links: [{ href: "/explorer", label: "Model explorer" }, ...LABS.map((l) => ({ href: l.href, label: l.label }))] },
  { title: "Research", links: [
    { href: "/data", label: "Data explorer" },
    { href: "/library", label: "Research library" },
    { href: "/library#model-card", label: "Model card" },
    { href: "/legacy", label: "Legacy CardioLens 1.x" },
  ] },
  { title: "Project", links: [
    { href: "/about", label: "About & limitations" },
    { href: SITE.repoUrl, label: "Source code on GitHub", external: true },
    { href: `${SITE.repoUrl}/blob/main/REPRODUCE.md`, label: "Reproduce the results", external: true },
  ] },
];

/** Footer — privacy line, link columns, standing disclaimer. */
export function Footer() {
  return (
    <footer className="mt-s9 border-t border-border bg-subtle">
      <div className="ruler" aria-hidden="true" />
      <div className="mx-auto max-w-wide px-s5 py-s8">
        <div className="grid gap-s7 lg:grid-cols-[1.3fr_2fr]">
          <div className="max-w-measure">
            <p className="flex items-center gap-s2 font-display text-xl text-ink">
              <LensMark className="h-5 w-5 text-accent" /> {SITE.tagline}
            </p>
            <p className="mt-s3 text-sm leading-normal text-muted">
              Every number on this site is read from the project&apos;s committed result files.
              The 2.0 model explorer computes scores entirely in your browser — nothing you enter
              leaves your device. The legacy 1.x demo sends inputs to its API only to compute a
              score; they are not stored.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-s5 sm:grid-cols-3">
            {COLS.map((c) => (
              <div key={c.title}>
                <h2 className="kicker">{c.title}</h2>
                <ul className="mt-s3 space-y-s2">
                  {c.links.map((l) => (
                    <li key={l.href}>
                      {l.external ? (
                        <a href={l.href} className="text-sm text-muted no-underline hover:text-ink" rel="noopener">
                          {l.label} <span aria-hidden="true">↗</span>
                        </a>
                      ) : (
                        <Link href={l.href} className="text-sm text-muted no-underline hover:text-ink">{l.label}</Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="mt-s7 border-t border-border pt-s5 font-mono text-2xs leading-relaxed text-muted">
          © 2026 {SITE.name} {SITE.version} — an educational machine-learning research project on public NHANES
          (CDC/NCHS, public domain) and UCI Heart Disease (CC BY 4.0) data. Not medical advice, not a clinical tool.
        </p>
      </div>
    </footer>
  );
}
