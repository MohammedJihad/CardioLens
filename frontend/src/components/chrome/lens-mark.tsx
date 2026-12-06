import * as React from "react";

/**
 * LensMark — the CardioLens 2.0 mark: an aperture ring with calibration ticks
 * and an off-centre focal point. Pure SVG, inherits currentColor.
 */
export function LensMark({ className }: { className?: string }) {
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      {ticks.map((a) => (
        <line
          key={a}
          x1="12" y1="1.2" x2="12" y2={a % 90 === 0 ? 3.6 : 2.6}
          stroke="currentColor" strokeWidth="1.1"
          transform={`rotate(${a} 12 12)`}
        />
      ))}
      <circle cx="13.6" cy="10.4" r="2.6" fill="currentColor" />
    </svg>
  );
}
