import { fileURLToPath } from "node:url";

const LEGACY = ["try", "results", "external", "thresholds", "transparency", "evidence"];

// STATIC_EXPORT=1 builds a fully static site (GitHub Pages or any static host).
// BASE_PATH is the sub-path it is served from, e.g. "/CardioLens" on GitHub Pages.
const STATIC_EXPORT = process.env.STATIC_EXPORT === "1";
const BASE_PATH = process.env.BASE_PATH ?? "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: fileURLToPath(new URL("../", import.meta.url)),
  reactStrictMode: true,
  poweredByHeader: false,
  ...(STATIC_EXPORT ? { output: "export", trailingSlash: true, basePath: BASE_PATH, images: { unoptimized: true } } : {}),
  // Node-only production build — no Python at build time. Data is read from the
  // committed snapshots in src/data/ (1.x) and src/data/v2/ (2.0).
  // Static hosts cannot run redirects/headers; the 404 page points to /legacy instead.
  ...(STATIC_EXPORT ? {} : {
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
  }),
};

export default nextConfig;
