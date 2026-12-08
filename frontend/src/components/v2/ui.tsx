import * as React from "react";
import { cn } from "@/lib/utils";

/** Page header for 2.0 pages: kicker, serif headline, lede and source chips. */
export function PageHeader({ kicker, title, lede, sources, children }: {
  kicker: string; title: React.ReactNode; lede?: React.ReactNode;
  sources?: { label: string; href: string }[]; children?: React.ReactNode;
}) {
  return (
    <header className="relative border-b border-border">
      <div className="grid-paper pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(180deg,#000,transparent_85%)]" aria-hidden="true" />
      <div className="relative mx-auto max-w-wide px-s5 pb-s6 pt-s7">
        <p className="eyebrow">{kicker}</p>
        <h1 className="mt-s3 max-w-[26ch] text-balance text-3xl leading-tight md:text-4xl">{title}</h1>
        {lede ? <p className="mt-s5 max-w-[62ch] text-lg leading-normal text-muted">{lede}</p> : null}
        {sources?.length ? <SourceChips sources={sources} className="mt-s5" /> : null}
        {children}
      </div>
    </header>
  );
}

export function SourceChips({ sources, className }: { sources: { label: string; href: string }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-s2", className)} aria-label="Source files">
      {sources.map((s) => (
        <li key={s.href}>
          <a href={s.href} rel="noopener" target="_blank"
            className="inline-flex items-center gap-s1 rounded-full border border-border bg-surface px-s3 py-[3px] font-mono text-2xs text-muted no-underline transition-colors hover:border-border-strong hover:text-ink">
            <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3"><path d="M2 1.5h5l3 3v6H2z M7 1.5v3h3" fill="none" stroke="currentColor" strokeWidth="1" /></svg>
            {s.label}<span className="sr-only"> (opens on GitHub in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Section({ id, kicker, title, intro, children, className }: {
  id?: string; kicker?: string; title: React.ReactNode; intro?: React.ReactNode; children?: React.ReactNode; className?: string;
}) {
  return (
    <section id={id} className={cn("mx-auto max-w-wide scroll-mt-24 px-s5 py-s8", className)}>
      <div className="max-w-[70ch]">
        {kicker ? <p className="kicker">{kicker}</p> : null}
        <h2 className="mt-s2 text-balance text-2xl leading-snug md:text-3xl">{title}</h2>
        {intro ? <div className="prose-cl mt-s4 text-base">{intro}</div> : null}
      </div>
      {children ? <div className="mt-s6">{children}</div> : null}
    </section>
  );
}

export function Panel({ className, children, title, note }: { className?: string; children: React.ReactNode; title?: string; note?: React.ReactNode }) {
  return (
    <div className={cn("figure p-s5 md:p-s6", className)}>
      {title ? <p className="kicker mb-s4">{title}</p> : null}
      {children}
      {note ? <p className="mt-s4 border-t border-border pt-s3 text-xs leading-relaxed text-muted">{note}</p> : null}
    </div>
  );
}

export function Stat({ label, value, sub, tone = "ink" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "ink" | "accent" | "drift" }) {
  return (
    <div className="border-l border-border pl-s4">
      <p className="kicker">{label}</p>
      <p className={cn("num mt-s1 font-display text-3xl leading-none",
        tone === "accent" && "text-accent-text", tone === "drift" && "text-drift")}>{value}</p>
      {sub ? <p className="mt-s2 text-xs leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

export function Finding({ children, label = "Finding" }: { children: React.ReactNode; label?: string }) {
  return (
    <aside className="relative rounded-md border border-border bg-surface py-s4 pl-s6 pr-s5 shadow-xs">
      <span className="absolute left-0 top-s4 h-[calc(100%-2rem)] w-[3px] rounded-r bg-accent" aria-hidden="true" />
      <p className="kicker text-accent-text">{label}</p>
      <div className="mt-s2 text-base leading-relaxed text-ink">{children}</div>
    </aside>
  );
}

export function Caveat({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-s2 text-xs leading-relaxed text-muted">
      <span aria-hidden="true" className="mt-[2px] inline-block h-3 w-3 shrink-0 rounded-full border border-border-strong" />
      <span>{children}</span>
    </p>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-sm border border-border bg-subtle p-[3px]">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("min-h-[36px] rounded-[6px] px-s3 text-sm transition-colors duration-fast",
            value === o.value ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
