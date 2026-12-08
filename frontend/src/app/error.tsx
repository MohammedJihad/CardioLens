"use client";

import * as React from "react";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-wide px-s5 py-s10">
      <p className="kicker">Something went wrong</p>
      <h1 className="mt-s2 text-3xl">This view could not be drawn.</h1>
      <p className="mt-s3 max-w-measure text-muted">The research data ships with the page, so a reload usually fixes it. Nothing you entered was sent anywhere.</p>
      <button type="button" onClick={reset} className="mt-s5 min-h-[44px] rounded-sm bg-primary px-s5 text-sm font-semibold text-onprimary">Try again</button>
    </div>
  );
}
