import type { NextConfig } from "next";

/**
 * CSP trade-off, deliberate: script-src keeps 'unsafe-inline' because the PPR
 * shell is prerendered at build time and Next's flight payload is inline scripts
 * with per-request content. A nonce-based strict CSP requires fully dynamic
 * rendering (see the bundled Next CSP guide), which would give up the static
 * shell and instant prefetch this app is built around. What the policy still
 * enforces: no framing, no plugins, no base/form hijacking, same-origin only.
 * Applied in production only — dev needs 'unsafe-eval' for React's debugging.
 */
const productionCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Auth.js beta.32 issues its own unauthenticated redirect from server
  // components to the built-in "/login" path and ignores `pages.signIn` there.
  // The real sign-in screen lives at /auth/login, so map the internal target
  // instead of duplicating the page.
  async redirects() {
    return [
      { source: "/login", destination: "/auth/login", permanent: false },
    ];
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    if (process.env.NODE_ENV === "production") {
      securityHeaders.push({ key: "Content-Security-Policy", value: productionCsp });
    }
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
