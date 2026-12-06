import { fileURLToPath } from "node:url";

const LEGACY = ["try", "results", "external", "thresholds", "transparency", "evidence"];

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: fileURLToPath(new URL("../", import.meta.url)),
  reactStrictMode: true,
  poweredByHeader: false,
  // Node-only production build — no Python at build time. Data is read from the
  // committed snapshots in src/data/ (1.x) and src/data/v2/ (2.0).
  async redirects() {
    // CardioLens 1.x pages moved under /legacy in 2.0; keep old links working.
    return LEGACY.map((p) => ({ source: `/${p}`, destination: `/legacy/${p}`, permanent: true }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
