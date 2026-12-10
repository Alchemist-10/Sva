import type { NextConfig } from "next";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);

// Static export: headers, CSP and /api paths are set by the edge (Caddy, #105), not by Next.
const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: root,
  turbopack: { root },
  transpilePackages: ["@sva/contracts"],
  poweredByHeader: false,
};

export default config;
