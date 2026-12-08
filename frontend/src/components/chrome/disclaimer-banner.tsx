import * as React from "react";

/**
 * DisclaimerBanner — calm, persistent, announced as a note. Applies to the
 * whole site (2.0 and the 1.x legacy pages).
 */
export function DisclaimerBanner() {
  return (
    <div role="note" className="border-b border-border bg-subtle">
      <div className="mx-auto flex max-w-wide flex-wrap items-baseline gap-x-s3 gap-y-s1 px-s5 py-s2">
        <span className="font-mono text-2xs uppercase tracking-eyebrow text-accent-text">
          Educational research platform
        </span>
        <span className="text-xs text-muted sm:text-sm">
          Not medical advice. Model scores on historical public research data — not a clinical tool.
        </span>
      </div>
    </div>
  );
}
