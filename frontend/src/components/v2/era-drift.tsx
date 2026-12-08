"use client";

/**
 * EraDrift — the CardioLens 2.0 signature figure. One frozen model, three eras:
 * discrimination (ROC-AUC, top lane) stays level while calibration-in-the-large
 * (observed / expected, bottom lane, log scale) swings around 1. All values are
 * passed in from the result files.
 */
import * as React from "react";
import { cn } from "@/lib/utils";

export type EraPoint = {
  key: string; label: string; cohort: string; role: string; horizon: string;
  auc: number; aucCi: [number, number]; oe: number; oeCi?: [number, number]; n: number; events: number;
};

export function EraDrift({ eras, compact = false }: { eras: EraPoint[]; compact?: boolean }) {
  const [active, setActive] = React.useState<string | null>(null);
  const W = 560, padL = 64, padR = 16;
  const colW = (W - padL - padR) / eras.length;
  const cx = (i: number) => padL + colW * (i + 0.5);
  // AUC lane
  const aY = (v: number) => 32 + (1 - (v - 0.6) / 0.35) * 120; // 0.60..0.95
  // O/E lane, log scale 0.5..2
  const oY = (v: number) => 204 + (1 - (Math.log(v) - Math.log(0.5)) / (Math.log(2) - Math.log(0.5))) * 120;
  const H = 356;
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label={`One frozen model evaluated in three eras. ROC-AUC: ${eras.map((e) => `${e.label} ${e.auc.toFixed(3)}`).join(", ")}. Observed to expected ratio: ${eras.map((e) => `${e.label} ${e.oe.toFixed(2)}`).join(", ")}.`}>
        <defs>
          <linearGradient id="drift-band" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--c-amber)" stopOpacity="0.10" />
            <stop offset="0.5" stopColor="var(--accent)" stopOpacity="0.10" />
            <stop offset="1" stopColor="var(--c-amber)" stopOpacity="0.10" />
          </linearGradient>
        </defs>
        {/* lane labels */}
        <text x={0} y={14} style={{ fontSize: 10, letterSpacing: "0.12em", fill: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>RANKING · ROC-AUC</text>
        <text x={0} y={186} style={{ fontSize: 10, letterSpacing: "0.12em", fill: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>LEVEL · OBSERVED / EXPECTED (LOG)</text>

        {/* AUC grid */}
        {[0.7, 0.8, 0.9].map((v) => (
          <g key={v}>
            <line x1={padL - 8} x2={W - padR} y1={aY(v)} y2={aY(v)} stroke="var(--border)" />
            <text x={padL - 12} y={aY(v)} textAnchor="end" dominantBaseline="middle" style={{ fontSize: 10, fill: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{v.toFixed(1)}</text>
          </g>
        ))}
        <line x1={padL - 8} x2={W - padR} y1={aY(0.7)} y2={aY(0.7)} stroke="var(--c-coral)" strokeDasharray="3 3" opacity={0.7} />
        {/* O/E grid */}
        <rect x={padL - 8} y={oY(1.25)} width={W - padR - padL + 8} height={oY(0.8) - oY(1.25)} fill="url(#drift-band)" />
        {[0.5, 0.67, 1, 1.5, 2].map((v) => (
          <g key={v}>
            <line x1={padL - 8} x2={W - padR} y1={oY(v)} y2={oY(v)} stroke={v === 1 ? "var(--text-muted)" : "var(--border)"} strokeDasharray={v === 1 ? "4 3" : undefined} />
            <text x={padL - 12} y={oY(v)} textAnchor="end" dominantBaseline="middle" style={{ fontSize: 10, fill: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{v === 1 ? "1.0" : v}</text>
          </g>
        ))}

        {/* connecting lines */}
        <polyline fill="none" stroke="var(--primary)" strokeWidth={1.4} opacity={0.5}
          points={eras.map((e, i) => `${cx(i)},${aY(e.auc)}`).join(" ")} />
        <polyline fill="none" stroke="var(--c-amber)" strokeWidth={1.4} opacity={0.55}
          points={eras.map((e, i) => `${cx(i)},${oY(e.oe)}`).join(" ")} />

        {eras.map((e, i) => {
          const on = active === null || active === e.key;
          return (
            <g key={e.key} opacity={on ? 1 : 0.35} style={{ transition: "opacity 200ms" }}
              onMouseEnter={() => setActive(e.key)} onMouseLeave={() => setActive(null)}>
              <rect x={cx(i) - colW / 2} y={10} width={colW} height={H - 10} fill="transparent" />
              <line x1={cx(i)} x2={cx(i)} y1={aY(e.aucCi[0])} y2={aY(e.aucCi[1])} stroke="var(--primary)" strokeWidth={2.4} strokeLinecap="round" />
              <circle cx={cx(i)} cy={aY(e.auc)} r={6} fill="var(--primary)" stroke="var(--bg-surface)" strokeWidth={2} />
              <text x={cx(i) + 10} y={aY(e.auc)} dominantBaseline="middle" className="num" style={{ fontSize: 11.5, fill: "var(--text)", fontFamily: "var(--font-mono)" }}>{e.auc.toFixed(3)}</text>

              {e.oeCi ? <line x1={cx(i)} x2={cx(i)} y1={oY(Math.min(2, e.oeCi[1]))} y2={oY(Math.max(0.5, e.oeCi[0]))} stroke="var(--c-amber)" strokeWidth={2.4} strokeLinecap="round" /> : null}
              <line x1={cx(i)} x2={cx(i)} y1={oY(1)} y2={oY(e.oe)} stroke="var(--c-amber)" strokeWidth={1} strokeDasharray="2 2" />
              <rect x={cx(i) - 6} y={oY(e.oe) - 6} width={12} height={12} transform={`rotate(45 ${cx(i)} ${oY(e.oe)})`} fill="var(--c-amber)" stroke="var(--bg-surface)" strokeWidth={2} />
              <text x={cx(i) + 11} y={oY(e.oe)} dominantBaseline="middle" className="num" style={{ fontSize: 11.5, fill: "var(--text)", fontFamily: "var(--font-mono)" }}>×{e.oe.toFixed(2)}</text>

              <text x={cx(i)} y={H - 12} textAnchor="middle" style={{ fontSize: 13, fill: "var(--text)", fontFamily: "var(--font-display)" }}>{e.label}</text>
            </g>
          );
        })}
      </svg>
      {!compact ? (
        <figcaption className="mt-s3 grid gap-s2 sm:grid-cols-3">
          {eras.map((e) => (
            <button key={e.key} type="button" onFocus={() => setActive(e.key)} onBlur={() => setActive(null)}
              onMouseEnter={() => setActive(e.key)} onMouseLeave={() => setActive(null)}
              className={cn("rounded-sm border border-border bg-surface px-s3 py-s2 text-left transition-colors",
                active === e.key && "border-border-strong")}>
              <span className="block font-mono text-2xs uppercase tracking-wide text-muted">{e.role}</span>
              <span className="block text-sm text-ink">{e.cohort}</span>
              <span className="num block font-mono text-2xs text-muted">n={e.n.toLocaleString("en-US")} · {e.events} deaths · {e.horizon}</span>
            </button>
          ))}
        </figcaption>
      ) : null}
    </figure>
  );
}
