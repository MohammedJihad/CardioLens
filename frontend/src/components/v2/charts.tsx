"use client";

/**
 * CardioLens 2.0 chart primitives — hand-built SVG so every figure shares one
 * visual grammar (hairline axes, mono tabular ticks, token colours, honest
 * intervals) and stays light. Each chart takes an accessible title/summary and
 * pairs with a <DataTable> fallback where the numbers matter.
 */
import * as React from "react";
import { cn } from "@/lib/utils";

type Scale = (v: number) => number;
const lin = (d0: number, d1: number, r0: number, r1: number): Scale => (v) =>
  r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

const AXIS = { fontFamily: "var(--font-mono)", fontSize: 10.5, fill: "var(--text-muted)" } as const;

function niceTicks(lo: number, hi: number, n = 5) {
  const span = hi - lo;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 1) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = React.useRef<T>(null);
  const [w, setW] = React.useState(fallback);
  React.useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ------------------------------------------------------------------ Forest */
export type ForestRow = {
  label: string;
  sub?: string;
  value: number;
  lo?: number;
  hi?: number;
  tone?: "primary" | "accent" | "muted" | "drift";
  emphasis?: boolean;
};

const TONE: Record<string, string> = {
  primary: "var(--primary)", accent: "var(--accent)", muted: "var(--text-muted)", drift: "var(--c-amber)",
};

export type NumFormat = "d3" | "d2" | "signed3";
const FORMATTERS: Record<NumFormat, (v: number) => string> = {
  d3: (v) => v.toFixed(3),
  d2: (v) => v.toFixed(2),
  signed3: (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(3),
};

export function ForestPlot({
  rows, domain, reference, referenceLabel, title, format: fmtKey = "d3", labelWidth = 190, log = false,
  band,
}: {
  rows: ForestRow[];
  domain: [number, number];
  reference?: number;
  referenceLabel?: string;
  title: string;
  format?: NumFormat;
  labelWidth?: number;
  log?: boolean;
  band?: [number, number];
}) {
  const format = FORMATTERS[fmtKey];
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = width < 520;
  const lw = narrow ? 0 : labelWidth;
  const rowH = narrow ? 46 : rows.some((r) => r.sub) ? 40 : 32;
  const top = 22, bottom = 28, right = narrow ? 12 : 86;
  const h = top + bottom + rows.length * rowH;
  const t = log ? Math.log : (v: number) => v;
  const x0 = lw + 12, x1 = width - right;
  const sx: Scale = (v) => lin(t(domain[0]), t(domain[1]), x0, x1)(t(v));
  const ticks = log
    ? [0.5, 0.67, 1, 1.5, 2].filter((v) => v >= domain[0] && v <= domain[1])
    : niceTicks(domain[0], domain[1], narrow ? 4 : 6);
  const clamp = (v: number) => Math.min(Math.max(v, domain[0]), domain[1]);
  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={h} role="img" aria-label={title} className="block overflow-visible">
        {band ? (
          <rect x={sx(band[0])} y={top - 6} width={sx(band[1]) - sx(band[0])} height={h - top - bottom + 6}
            fill="var(--accent)" opacity={0.08} />
        ) : null}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={top - 6} y2={h - bottom} stroke="var(--border)" />
            <text x={sx(v)} y={h - bottom + 16} textAnchor="middle" style={AXIS}>{log ? v : String(+v.toFixed(3))}</text>
          </g>
        ))}
        {reference !== undefined ? (
          <g>
            <line x1={sx(reference)} x2={sx(reference)} y1={top - 10} y2={h - bottom} stroke="var(--c-coral)" strokeDasharray="4 3" />
            {referenceLabel ? (
              <text x={sx(reference) + 5} y={top - 10} style={{ ...AXIS, fill: "var(--c-coral)" }}>{referenceLabel}</text>
            ) : null}
          </g>
        ) : null}
        {rows.map((r, i) => {
          const y = top + i * rowH + (narrow ? 30 : rowH / 2);
          const c = TONE[r.tone ?? "primary"];
          return (
            <g key={`${r.label}-${i}`}>
              {narrow ? (
                <text x={0} y={y - 16} style={{ fontFamily: "var(--font-body)", fontSize: 12.5, fill: "var(--text)", fontWeight: r.emphasis ? 600 : 400 }}>
                  {r.label}
                </text>
              ) : (
                <>
                  <text x={lw} y={r.sub ? y - 4 : y + 1} textAnchor="end" dominantBaseline="middle"
                    style={{ fontFamily: "var(--font-body)", fontSize: 13, fill: "var(--text)", fontWeight: r.emphasis ? 600 : 400 }}>
                    {r.label}
                  </text>
                  {r.sub ? <text x={lw} y={y + 15} textAnchor="end" style={{ ...AXIS, fontSize: 9.5 }}>{r.sub}</text> : null}
                </>
              )}
              {r.lo !== undefined && r.hi !== undefined ? (
                <line x1={sx(clamp(r.lo))} x2={sx(clamp(r.hi))} y1={y} y2={y} stroke={c} strokeWidth={r.emphasis ? 2.4 : 1.6} strokeLinecap="round" />
              ) : null}
              <circle cx={sx(clamp(r.value))} cy={y} r={r.emphasis ? 5.5 : 4.2} fill={r.emphasis ? c : "var(--bg-surface)"} stroke={c} strokeWidth={1.8} />
              {!narrow ? (
                <text x={width - right + 10} y={y + 1} dominantBaseline="middle" className="num" style={{ ...AXIS, fill: "var(--text)" }}>
                  {format(r.value)}
                </text>
              ) : (
                <text x={width} y={y - 16} textAnchor="end" className="num" style={{ ...AXIS, fill: "var(--text)" }}>
                  {format(r.value)}{r.lo !== undefined ? ` [${format(r.lo)}–${format(r.hi!)}]` : ""}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------- Reliability */
export type Series = { key: string; label: string; color: string; points: { x: number; y: number; n?: number }[]; dashed?: boolean };

export function ReliabilityChart({ series, max, title, height = 340, xLabel = "Mean predicted risk", yLabel = "Observed rate" }: {
  series: Series[]; max?: number; title: string; height?: number; xLabel?: string; yLabel?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { l: 48, r: 14, t: 12, b: 42 };
  const lim = max ?? Math.max(0.05, ...series.flatMap((s) => s.points.flatMap((p) => [p.x, p.y]))) * 1.08;
  const sx = lin(0, lim, m.l, width - m.r);
  const sy = lin(0, lim, height - m.b, m.t);
  const ticks = niceTicks(0, lim, 5);
  const [hover, setHover] = React.useState<{ s: Series; p: { x: number; y: number; n?: number } } | null>(null);
  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={title} className="block">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={m.t} y2={height - m.b} stroke="var(--border)" />
            <line x1={m.l} x2={width - m.r} y1={sy(v)} y2={sy(v)} stroke="var(--border)" />
            <text x={sx(v)} y={height - m.b + 15} textAnchor="middle" style={AXIS}>{fmtPct(v)}</text>
            <text x={m.l - 6} y={sy(v)} textAnchor="end" dominantBaseline="middle" style={AXIS}>{fmtPct(v)}</text>
          </g>
        ))}
        <line x1={sx(0)} y1={sy(0)} x2={sx(lim)} y2={sy(lim)} stroke="var(--text-muted)" strokeDasharray="3 4" />
        <text x={sx(lim * 0.97)} y={sy(lim * 0.97) - 6} textAnchor="end" style={AXIS}>perfect calibration</text>
        {series.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined}
              points={s.points.map((p) => `${sx(Math.min(p.x, lim))},${sy(Math.min(p.y, lim))}`).join(" ")} />
            {s.points.map((p, i) => (
              <circle key={i} cx={sx(Math.min(p.x, lim))} cy={sy(Math.min(p.y, lim))} r={3.6} fill="var(--bg-surface)" stroke={s.color} strokeWidth={1.8}
                onMouseEnter={() => setHover({ s, p })} onMouseLeave={() => setHover(null)} />
            ))}
          </g>
        ))}
        <text x={(m.l + width - m.r) / 2} y={height - 6} textAnchor="middle" style={{ ...AXIS, fontSize: 11 }}>{xLabel}</text>
        <text transform={`translate(12 ${(m.t + height - m.b) / 2}) rotate(-90)`} textAnchor="middle" style={{ ...AXIS, fontSize: 11 }}>{yLabel}</text>
      </svg>
      {hover ? (
        <div className="pointer-events-none absolute right-2 top-2 rounded-sm border border-border bg-surface px-s3 py-s2 font-mono text-2xs text-ink shadow-md">
          <span style={{ color: hover.s.color }}>●</span> {hover.s.label}<br />
          predicted {fmtPct(hover.p.x, 1)} · observed {fmtPct(hover.p.y, 1)}{hover.p.n ? ` · n=${hover.p.n.toLocaleString("en-US")}` : ""}
        </div>
      ) : null}
      <Legend items={series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed }))} />
    </div>
  );
}

export function fmtPct(v: number, d?: number) {
  const digits = d ?? (v < 0.1 ? 1 : 0);
  return `${(v * 100).toFixed(digits)}%`;
}

export function Legend({ items, className }: { items: { label: string; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <ul className={cn("mt-s2 flex flex-wrap gap-x-s4 gap-y-s1", className)}>
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-s2 text-xs text-muted">
          <svg width="18" height="8" aria-hidden="true">
            <line x1="0" x2="18" y1="4" y2="4" stroke={i.color} strokeWidth="2.4" strokeDasharray={i.dashed ? "4 3" : undefined} />
          </svg>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------------------------------------- Histogram */
export function MiniHistogram({ edges, series, title, height = 120, unit }: {
  edges: number[]; series: { label: string; color: string; counts: number[] }[]; title: string; height?: number; unit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(320);
  const m = { l: 6, r: 6, t: 6, b: 22 };
  const shares = series.map((s) => {
    const tot = s.counts.reduce((a, b) => a + b, 0) || 1;
    return s.counts.map((c) => c / tot);
  });
  const ymax = Math.max(...shares.flat(), 0.01);
  const sx = lin(edges[0], edges[edges.length - 1], m.l, width - m.r);
  const sy = lin(0, ymax, height - m.b, m.t);
  const ticks = niceTicks(edges[0], edges[edges.length - 1], 4);
  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={title} className="block">
        <line x1={m.l} x2={width - m.r} y1={height - m.b} y2={height - m.b} stroke="var(--border-strong)" />
        {ticks.map((v) => (
          <text key={v} x={sx(v)} y={height - 6} textAnchor="middle" style={AXIS}>{v}{unit === "%" ? "%" : ""}</text>
        ))}
        {series.map((s, k) => (
          <path key={s.label} fill={s.color} fillOpacity={series.length > 1 ? 0.16 : 0.22} stroke={s.color} strokeWidth={1.4}
            d={
              `M${sx(edges[0])},${sy(0)} ` +
              shares[k].map((v, i) => `L${sx(edges[i])},${sy(v)} L${sx(edges[i + 1])},${sy(v)}`).join(" ") +
              ` L${sx(edges[edges.length - 1])},${sy(0)} Z`
            } />
        ))}
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------- Data table */
export function DataTable({ caption, head, rows, className }: {
  caption: string; head: string[]; rows: (string | number | React.ReactNode)[][]; className?: string;
}) {
  return (
    <div className={cn("overflow-x-auto rounded-md border border-border", className)}>
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-subtle">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn("px-s3 py-s2 font-mono text-2xs font-medium uppercase tracking-wide text-muted", i > 0 && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border">
              {r.map((c, j) => (
                j === 0
                  ? <th key={j} scope="row" className="px-s3 py-s2 font-normal text-ink">{c}</th>
                  : <td key={j} className="num px-s3 py-s2 text-right font-mono text-xs text-ink">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
