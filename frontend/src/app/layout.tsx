import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeScript } from "@/components/chrome/theme-script";
import { DisclaimerBanner } from "@/components/chrome/disclaimer-banner";
import { Navigation } from "@/components/chrome/navigation";
import { Footer } from "@/components/chrome/footer";
import { SITE } from "@/lib/site";

// Fonts are self-hosted (latin subset, SIL OFL 1.1 — licences in ./fonts) so builds
// never depend on fetching Google Fonts at build time.
const newsreader = localFont({
  src: "./fonts/newsreader-latin-wght-normal.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-newsreader",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const hanken = localFont({
  src: "./fonts/hanken-grotesk-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-hanken",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

const plexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex-mono",
  fallback: ["ui-monospace", "SF Mono", "Cascadia Code", "monospace"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://cardiolens-psi.vercel.app"),
  title: {
    default: "CardioLens 2.0 — a research lens on cardiovascular risk models",
    template: "%s · CardioLens 2.0",
  },
  description: SITE.description,
  openGraph: {
    title: "CardioLens 2.0",
    description: SITE.description,
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAF7" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1117" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const fontVars = `${newsreader.variable} ${hanken.variable} ${plexMono.variable}`;
  return (
    <html lang="en" suppressHydrationWarning className={fontVars}>
      <body className="min-h-screen bg-bg text-ink antialiased">
        <ThemeScript />
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <header>
          <DisclaimerBanner />
          <Navigation />
        </header>
        <main id="main-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
