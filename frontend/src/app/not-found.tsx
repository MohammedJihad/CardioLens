import Link from "next/link";
import { LensMark } from "@/components/chrome/lens-mark";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-wide flex-col items-start px-s5 py-s10">
      <LensMark className="h-10 w-10 text-accent" />
      <p className="kicker mt-s5">404 · out of focus</p>
      <h1 className="mt-s2 text-4xl">This page isn&apos;t in the lens.</h1>
      <p className="mt-s4 max-w-measure text-muted">The address may have changed — CardioLens 1.x pages now live under <Link href="/legacy">/legacy</Link>.</p>
      <div className="mt-s6 flex gap-s4 font-mono text-sm">
        <Link href="/">Home</Link><Link href="/explorer">Model explorer</Link><Link href="/library">Library</Link>
      </div>
    </div>
  );
}
