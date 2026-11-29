import fs from "node:fs";
import path from "node:path";

import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// One .env at the repository root serves the importer, Docker Compose and the web app.
// forceReload: Next has already loaded (and cached) web/.env* by the time this runs.
loadEnvConfig(path.resolve(process.cwd(), ".."), process.env.NODE_ENV !== "production", console, true);

// OPENSTATE_ENV_FILE=.env.neon points the local admin dashboard at Neon instead
// (docs/Deployment Guide). Values in that file override .env.
const extraEnv = process.env.OPENSTATE_ENV_FILE;
if (extraEnv) {
  const file = path.resolve(process.cwd(), "..", extraEnv);
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) {
      process.env[match[1]] = match[2];
    }
  }
}

// Same headers Caddy adds on the VPS (deploy/Caddyfile), so Vercel gets them too.
// No Content-Security-Policy yet: Next.js inline scripts would need nonces.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // The admin instance builds into its own folder so both dev servers can run at once.
  distDir: process.env.ADMIN_MODE === "1" ? ".next-admin" : ".next",
  // Docker images use the standalone server; Vercel builds its own output.
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
};

export default nextConfig;
