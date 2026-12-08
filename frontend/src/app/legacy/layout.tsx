import Link from "next/link";

/** Every /legacy page carries a ribbon: this is the historical 1.x model, a different task. */
export default function LegacyLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="border-b border-border bg-[color-mix(in_srgb,var(--c-amber)_10%,var(--bg))]">
        <div className="mx-auto flex max-w-wide flex-wrap items-center gap-x-s3 gap-y-s1 px-s5 py-s2 text-xs">
          <span className="rounded-full border border-border-strong px-s2 font-mono text-2xs uppercase tracking-wide text-ink">Legacy 1.x</span>
          <span className="text-muted">Historical model: random forest on 303 Cleveland patients, predicting angiographic findings — a different task and population from CardioLens 2.0.</span>
          <Link href="/legacy" className="font-mono text-2xs text-ink">the story →</Link>
        </div>
      </div>
      {children}
    </>
  );
}
