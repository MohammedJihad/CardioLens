"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LABS, NAV_LINKS } from "@/lib/site";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./theme-toggle";
import { LensMark } from "./lens-mark";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

const linkCls = (active: boolean) =>
  cn(
    "inline-flex min-h-[40px] items-center rounded-sm px-s3 text-sm no-underline transition-colors duration-fast",
    active ? "text-ink" : "text-muted hover:bg-subtle hover:text-ink"
  );

/**
 * Navigation — wordmark, Model explorer, a "Labs" disclosure, the remaining
 * links and the theme toggle. Sticky, hairline, blurred. Under `lg` it becomes
 * a single disclosure panel. Escape closes any open menu and returns focus.
 */
export function Navigation() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = React.useState(false);
  const [labsOpen, setLabsOpen] = React.useState(false);
  const labsBtn = React.useRef<HTMLButtonElement>(null);
  const labsWrap = React.useRef<HTMLLIElement>(null);
  const labsActive = pathname.startsWith("/lab/");

  React.useEffect(() => {
    setOpen(false);
    setLabsOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!labsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLabsOpen(false);
        labsBtn.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!labsWrap.current?.contains(e.target as Node)) setLabsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [labsOpen]);

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-sticky border-b border-border bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-md"
    >
      <div className="mx-auto flex h-[60px] max-w-wide items-center justify-between gap-s4 px-s5">
        <Link href="/" className="group flex items-center gap-s2 text-ink no-underline" aria-label="CardioLens home">
          <LensMark className="h-[22px] w-[22px] text-accent transition-transform duration-slow ease-entrance group-hover:rotate-[30deg]" />
          <span className="font-display text-lg font-medium tracking-tight">CardioLens</span>
          <span className="rounded-full border border-border px-s2 py-[1px] font-mono text-2xs text-muted">2.0</span>
        </Link>

        <ul className="hidden items-center gap-s1 lg:flex">
          <li>
            <Link href="/explorer" aria-current={isActive(pathname, "/explorer") ? "page" : undefined}
              className={linkCls(isActive(pathname, "/explorer"))}>
              Model explorer
            </Link>
          </li>
          <li ref={labsWrap} className="relative">
            <button
              ref={labsBtn}
              type="button"
              aria-expanded={labsOpen}
              aria-controls="labs-menu"
              onClick={() => setLabsOpen((v) => !v)}
              className={cn(linkCls(labsActive), "gap-s1")}
            >
              Labs
              <svg aria-hidden="true" viewBox="0 0 12 12" className={cn("h-3 w-3 transition-transform duration-fast", labsOpen && "rotate-180")}>
                <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
            {labsOpen ? (
              <div id="labs-menu" className="absolute left-1/2 top-[calc(100%+8px)] w-[22rem] -translate-x-1/2 rounded-md border border-border bg-surface p-s2 shadow-lg">
                <ul>
                  {LABS.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}
                        className="block rounded-sm px-s3 py-s2 no-underline hover:bg-subtle">
                        <span className="block text-sm font-semibold text-ink">{l.label}</span>
                        <span className="block text-xs text-muted">{l.blurb}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
          {NAV_LINKS.filter((l) => l.href !== "/explorer").map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}
                className={linkCls(isActive(pathname, l.href))}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-s2">
          <ThemeToggle />
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-border bg-subtle text-ink transition-colors duration-fast hover:bg-border lg:hidden"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4">
              {open ? (
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" />
              ) : (
                <path d="M2 4.5h12M2 8h12M2 11.5h12" stroke="currentColor" strokeWidth="1.6" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <div id="mobile-nav" className="max-h-[calc(100vh-60px)] overflow-y-auto border-t border-border bg-surface px-s5 py-s4 lg:hidden">
          <ul className="space-y-s1">
            <li>
              <Link href="/explorer" className="flex min-h-[44px] items-center text-base text-ink no-underline">Model explorer</Link>
            </li>
          </ul>
          <p className="eyebrow mt-s4">Labs</p>
          <ul className="mt-s1 space-y-s1">
            {LABS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}
                  className="flex min-h-[44px] items-center text-base text-ink no-underline">{l.label}</Link>
              </li>
            ))}
          </ul>
          <ul className="mt-s4 space-y-s1 border-t border-border pt-s3">
            {NAV_LINKS.filter((l) => l.href !== "/explorer").map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}
                  className="flex min-h-[44px] items-center text-base text-ink no-underline">{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </nav>
  );
}
