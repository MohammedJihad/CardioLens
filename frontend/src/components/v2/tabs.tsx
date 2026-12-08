"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Accessible tabs (WAI-ARIA tablist with arrow-key navigation). Panels are server-rendered children. */
export function Tabs({ labels, children, label }: { labels: string[]; children: React.ReactNode[]; label: string }) {
  const [i, setI] = React.useState(0);
  const ids = React.useId();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent) => {
    const n = labels.length;
    let j = i;
    if (e.key === "ArrowRight") j = (i + 1) % n;
    else if (e.key === "ArrowLeft") j = (i - 1 + n) % n;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = n - 1;
    else return;
    e.preventDefault();
    setI(j);
    refs.current[j]?.focus();
  };
  return (
    <div>
      <div role="tablist" aria-label={label} onKeyDown={onKey} className="inline-flex flex-wrap gap-s1 rounded-sm border border-border bg-subtle p-[3px]">
        {labels.map((l, k) => (
          <button key={l} ref={(el) => { refs.current[k] = el; }} role="tab" type="button" id={`${ids}-t${k}`}
            aria-selected={i === k} aria-controls={`${ids}-p${k}`} tabIndex={i === k ? 0 : -1} onClick={() => setI(k)}
            className={cn("min-h-[36px] rounded-[6px] px-s3 text-sm transition-colors", i === k ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink")}>
            {l}
          </button>
        ))}
      </div>
      {children.map((c, k) => (
        <div key={k} role="tabpanel" id={`${ids}-p${k}`} aria-labelledby={`${ids}-t${k}`} hidden={i !== k} className="mt-s5">
          {c}
        </div>
      ))}
    </div>
  );
}
